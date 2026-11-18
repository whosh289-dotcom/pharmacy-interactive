"""
HTTP Application Server for Molecular Docking Studio.
Provides UI and REST endpoint for 2-input automated protein-ligand docking.
"""
import os
import sys
import json
import uuid
import tempfile
import traceback
from http.server import HTTPServer, SimpleHTTPRequestHandler
import docking_core

PORT = 8089
BASE_DIR = os.path.dirname(os.path.abspath(__file__))

class DockingRequestHandler(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        # Serve index.html or static files directly from BASE_DIR
        clean_path = path.split('?', 1)[0].split('#', 1)[0]
        if clean_path in ("/", "/index.html"):
            return os.path.join(BASE_DIR, "index.html")
        return super().translate_path(path)

    def do_POST(self):
        if self.path == "/api/dock":
            content_length = int(self.headers.get('Content-Length', 0))
            post_data = self.rfile.read(content_length).decode('utf-8')
            
            try:
                params = json.loads(post_data)
                protein_input = params.get("protein", "").strip()
                ligand_input = params.get("ligand", "").strip()
                remove_water = params.get("removeWater", True)
                add_polar_h = params.get("addPolarH", True)
                minimize_energy = params.get("minimizeEnergy", True)
                exhaustiveness = int(params.get("exhaustiveness", 8))

                if not protein_input or not ligand_input:
                    self._send_json({"success": False, "error": "Both protein and ligand inputs are required."}, status=400)
                    return

                # Create dedicated workspace directory for this docking run
                run_id = uuid.uuid4().hex[:8]
                run_dir = os.path.join(BASE_DIR, "runs", f"run_{run_id}")
                os.makedirs(run_dir, exist_ok=True)

                raw_protein = os.path.join(run_dir, "raw_protein.pdb")
                clean_protein = os.path.join(run_dir, "clean_protein.pdb")
                receptor_pdbqt = os.path.join(run_dir, "receptor.pdbqt")
                ligand_pdbqt = os.path.join(run_dir, "ligand.pdbqt")
                docked_pdbqt = os.path.join(run_dir, "docked_poses.pdbqt")
                best_pose_pdb = os.path.join(run_dir, "best_pose.pdb")
                complex_pdb = os.path.join(run_dir, "complex.pdb")

                # Step 1: Protein Input Handling
                if os.path.exists(protein_input):
                    import shutil
                    shutil.copyfile(protein_input, raw_protein)
                else:
                    docking_core.fetch_pdb_from_rcsb(protein_input, raw_protein)

                # Step 2: Discovery Studio cleaning (waters, non-protein heteroatoms)
                stats = docking_core.clean_protein_structure(
                    raw_protein, 
                    clean_protein, 
                    remove_water=remove_water, 
                    remove_hetero=True
                )

                # Step 3: PyRx Macromolecule Setup (polar H, Gasteiger charges, rigid PDBQT)
                receptor_info = docking_core.prepare_receptor_pdbqt(clean_protein, receptor_pdbqt)

                # Step 4: Ligand Preparation (MMFF94 energy minimization, rotatable bonds)
                is_smiles = not os.path.exists(ligand_input)
                lig_info = docking_core.prepare_ligand_pdbqt(ligand_input, ligand_pdbqt, is_smiles=is_smiles)

                # Step 5: Vina Docking Calculation
                center = receptor_info["center"]
                box_size = receptor_info["box_suggested"]
                poses = docking_core.run_vina_docking(
                    receptor_pdbqt=receptor_pdbqt,
                    ligand_pdbqt=ligand_pdbqt,
                    out_pdbqt=docked_pdbqt,
                    center=center,
                    box_size=box_size,
                    exhaustiveness=exhaustiveness
                )

                # Step 6: Post-docking extraction and complex generation
                docking_core.extract_best_pose_to_pdb(docked_pdbqt, best_pose_pdb)
                docking_core.combine_complex(clean_protein, best_pose_pdb, complex_pdb)

                with open(complex_pdb, "r") as f:
                    complex_content = f.read()

                response = {
                    "success": True,
                    "run_id": run_id,
                    "stats": stats,
                    "center": center,
                    "box_size": box_size,
                    "rotatable_bonds": lig_info.get("rotatable_bonds", 0),
                    "poses": poses,
                    "complex_pdb": complex_content
                }
                self._send_json(response)

            except Exception as e:
                traceback.print_exc()
                self._send_json({"success": False, "error": str(e)}, status=500)
        else:
            self._send_json({"error": "Endpoint not found"}, status=404)

    def _send_json(self, data, status=200):
        body = json.dumps(data).encode('utf-8')
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

def run():
    os.chdir(BASE_DIR)
    os.makedirs(os.path.join(BASE_DIR, "runs"), exist_ok=True)
    server = HTTPServer(('127.0.0.1', PORT), DockingRequestHandler)
    print(f"Molecular Docking Studio running at http://127.0.0.1:{PORT}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass

if __name__ == "__main__":
    run()
