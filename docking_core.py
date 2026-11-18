"""
Core Docking Engine:
Automates Protein Preparation (Discovery Studio equivalent) and Ligand Preparation (PyRx/OpenBabel equivalent),
then calculates binding affinity with AutoDock Vina.
"""
import os
import sys
import re
import math
import shutil
import subprocess
import urllib.request
from typing import Dict, Any, Optional, Tuple, List

BIN_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "bin")
VINA_PATH = os.path.join(BIN_DIR, "vina")
if not os.path.exists(VINA_PATH):
    # Try system path
    vina_sys = shutil.which("vina")
    if vina_sys:
        VINA_PATH = vina_sys

def fetch_pdb_from_rcsb(pdb_id: str, out_path: str) -> str:
    """Fetch 3D crystal structure directly from RCSB PDB using curl or local cache."""
    pdb_id = pdb_id.strip().upper()
    local_sample = os.path.join(os.path.dirname(os.path.abspath(__file__)), f"sample_{pdb_id.lower()}.pdb")
    if os.path.exists(local_sample):
        shutil.copyfile(local_sample, out_path)
        return out_path

    url = f"https://files.rcsb.org/download/{pdb_id}.pdb"
    cmd = ["curl", "-k", "-sL", "-o", out_path, url]
    subprocess.run(cmd, check=True)
    if not os.path.exists(out_path) or os.path.getsize(out_path) < 100:
        raise RuntimeError(f"Could not download PDB structure for ID: {pdb_id}")
    return out_path

def clean_protein_structure(input_pdb: str, clean_pdb: str, remove_water: bool = True, remove_hetero: bool = True) -> Dict[str, Any]:
    """
    Discovery Studio preparation step:
    - Removes crystallographic water molecules (HOH, WAT, TIP3, etc.)
    - Removes non-protein heteroatoms (salts, buffers, crystallizing agents)
    - Retains peptide backbone and amino acid residues
    """
    water_res = {"HOH", "WAT", "TIP3", "H2O", "DOD"}
    stats = {
        "water_atoms_removed": 0,
        "hetero_atoms_removed": 0,
        "protein_atoms_kept": 0,
        "chains": set(),
        "extracted_ligand_residues": set()
    }
    
    with open(input_pdb, "r", encoding="utf-8", errors="ignore") as fin, open(clean_pdb, "w", encoding="utf-8") as fout:
        for line in fin:
            record = line[:6].strip()
            if record == "ATOM":
                res_name = line[17:20].strip()
                chain_id = line[21:22].strip()
                if chain_id:
                    stats["chains"].add(chain_id)
                if remove_water and res_name in water_res:
                    stats["water_atoms_removed"] += 1
                    continue
                fout.write(line)
                stats["protein_atoms_kept"] += 1
            elif record == "HETATM":
                res_name = line[17:20].strip()
                if remove_water and res_name in water_res:
                    stats["water_atoms_removed"] += 1
                    continue
                stats["extracted_ligand_residues"].add(res_name)
                if remove_hetero:
                    stats["hetero_atoms_removed"] += 1
                    continue
                fout.write(line)
            elif record in ("TER", "ENDMDL", "END"):
                fout.write(line)
                
    stats["chains"] = sorted(list(stats["chains"]))
    stats["extracted_ligand_residues"] = sorted(list(stats["extracted_ligand_residues"]))
    return stats

def prepare_receptor_pdbqt(clean_pdb: str, out_pdbqt: str, ph: float = 7.4) -> Dict[str, Any]:
    """
    PyRx Macromolecule setup step:
    Adds polar hydrogens according to physiological pH (7.4), assigns Gasteiger charges,
    and sets rigid receptor format for AutoDock Vina.
    """
    obabel_bin = shutil.which("obabel") or "/Library/Frameworks/Python.framework/Versions/3.14/bin/obabel"
    cmd = [
        obabel_bin,
        clean_pdb,
        "-O", out_pdbqt,
        "-p", str(ph),
        "-xr"  # rigid receptor PDBQT
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0 or not os.path.exists(out_pdbqt):
        raise RuntimeError(f"OpenBabel receptor conversion failed: {res.stderr}")
    
    # Calculate receptor bounding box and geometric center
    coords = []
    with open(out_pdbqt, "r") as f:
        for line in f:
            if line.startswith("ATOM"):
                try:
                    coords.append((float(line[30:38]), float(line[38:46]), float(line[46:54])))
                except ValueError:
                    pass
    if not coords:
        raise ValueError("Receptor PDBQT contains no ATOM coordinates.")
    
    cx = sum(c[0] for c in coords) / len(coords)
    cy = sum(c[1] for c in coords) / len(coords)
    cz = sum(c[2] for c in coords) / len(coords)
    
    min_x = min(c[0] for c in coords); max_x = max(c[0] for c in coords)
    min_y = min(c[1] for c in coords); max_y = max(c[1] for c in coords)
    min_z = min(c[2] for c in coords); max_z = max(c[2] for c in coords)
    
    return {
        "center": (round(cx, 3), round(cy, 3), round(cz, 3)),
        "box_suggested": (
            round(min(30.0, max(18.0, (max_x - min_x) * 0.4)), 1),
            round(min(30.0, max(18.0, (max_y - min_y) * 0.4)), 1),
            round(min(30.0, max(18.0, (max_z - min_z) * 0.4)), 1)
        ),
        "total_atoms": len(coords)
    }

def prepare_ligand_pdbqt(ligand_input: str, out_pdbqt: str, is_smiles: bool = True) -> Dict[str, Any]:
    """
    PyRx Ligand Preparation step:
    - 3D conformation generation
    - Addition of hydrogens
    - MMFF94 force field energy minimization
    - Flexible rotatable bond assignment and conversion to PDBQT
    """
    obabel_bin = shutil.which("obabel") or "/Library/Frameworks/Python.framework/Versions/3.14/bin/obabel"
    
    tmp_input = out_pdbqt + ".tmp_in"
    if is_smiles:
        with open(tmp_input + ".smi", "w") as f:
            f.write(f"{ligand_input.strip()} Ligand\n")
        in_file = tmp_input + ".smi"
        in_fmt = "-ismi"
    else:
        in_file = ligand_input
        ext = os.path.splitext(ligand_input)[1].lstrip(".").lower() or "pdb"
        in_fmt = f"-i{ext}"

    cmd = [
        obabel_bin,
        in_fmt, in_file,
        "-opdbqt",
        "-O", out_pdbqt,
        "--gen3d",
        "--minimize",
        "--ff", "MMFF94",
        "--steps", "500"
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if os.path.exists(tmp_input + ".smi"):
        os.remove(tmp_input + ".smi")
        
    if res.returncode != 0 or not os.path.exists(out_pdbqt):
        raise RuntimeError(f"Ligand preparation failed: {res.stderr}")
    
    # Check torsions / rotatable bonds
    torsions = 0
    with open(out_pdbqt, "r") as f:
        for line in f:
            if line.startswith("TORSDOF"):
                try:
                    torsions = int(line.split()[1])
                except:
                    pass
    return {"rotatable_bonds": torsions, "file": out_pdbqt}

def run_vina_docking(
    receptor_pdbqt: str,
    ligand_pdbqt: str,
    out_pdbqt: str,
    center: Tuple[float, float, float],
    box_size: Tuple[float, float, float] = (22.0, 22.0, 22.0),
    exhaustiveness: int = 8,
    num_modes: int = 9
) -> List[Dict[str, Any]]:
    """
    Runs AutoDock Vina wizard calculation with grid box settings and parses affinity table.
    """
    if not os.path.exists(VINA_PATH):
        raise FileNotFoundError(f"AutoDock Vina binary not found at {VINA_PATH}")

    cmd = [
        VINA_PATH,
        "--receptor", receptor_pdbqt,
        "--ligand", ligand_pdbqt,
        "--center_x", str(center[0]),
        "--center_y", str(center[1]),
        "--center_z", str(center[2]),
        "--size_x", str(box_size[0]),
        "--size_y", str(box_size[1]),
        "--size_z", str(box_size[2]),
        "--exhaustiveness", str(exhaustiveness),
        "--num_modes", str(num_modes),
        "--out", out_pdbqt
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"AutoDock Vina failed:\n{res.stderr or res.stdout}")
        
    poses = []
    # Parse Vina standard tabular output
    # mode |   affinity | dist from best mode
    #      | (kcal/mol) | rmsd l.b.| rmsd u.b.
    # -----+------------+----------+----------
    #    1       -10.47          0          0
    parsing_table = False
    for line in res.stdout.splitlines():
        if "-----+------------+----------+----------" in line:
            parsing_table = True
            continue
        if parsing_table:
            parts = line.strip().split()
            if len(parts) >= 4 and parts[0].isdigit():
                poses.append({
                    "mode": int(parts[0]),
                    "affinity_kcal_mol": float(parts[1]),
                    "rmsd_lb": float(parts[2]),
                    "rmsd_ub": float(parts[3])
                })
            elif not line.strip():
                if poses:
                    break

    return poses

def extract_best_pose_to_pdb(docked_pdbqt: str, out_pdb: str) -> str:
    """Extract mode 1 (best pose) from docked pdbqt into standard PDB."""
    obabel_bin = shutil.which("obabel") or "/Library/Frameworks/Python.framework/Versions/3.14/bin/obabel"
    cmd = [obabel_bin, "-ipdbqt", docked_pdbqt, "-opdb", "-O", out_pdb, "-f", "1", "-l", "1"]
    subprocess.run(cmd, capture_output=True, check=True)
    return out_pdb

def combine_complex(clean_protein_pdb: str, ligand_pose_pdb: str, complex_pdb: str) -> str:
    """Combine receptor and docked pose into single PDB file for 3D visualization."""
    with open(complex_pdb, "w") as fout:
        with open(clean_protein_pdb, "r") as f_prot:
            for line in f_prot:
                if not line.startswith("END"):
                    fout.write(line)
        fout.write("TER\n")
        with open(ligand_pose_pdb, "r") as f_lig:
            for line in f_lig:
                if line.startswith("ATOM") or line.startswith("HETATM"):
                    fout.write(line)
        fout.write("END\n")
    return complex_pdb
