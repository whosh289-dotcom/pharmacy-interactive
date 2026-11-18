/**
 * Pharmacy Interactive — ICH Q1A / Q1B / Q1E Stability & Chemical Reaction Engine
 *
 * Implements:
 * 1. Multi-modal drug & structure ingestion (SMILES, InChI, SDF/MOL, PDB, Name, CAS, CID)
 * 2. Automated chemical reaction & degradation pathway analyzer
 * 3. Coupled Arrhenius & Peck-Guenther humidity-temperature exponential decay solver
 * 4. Full ICH Q1A(R2) reference matrix, Q1B photostability and Q1E shelf-life reporting
 */

import { DRUG_STRUCTURES } from "./data/pk_monographs.js";

export const R_GAS = 8.314462618; // J/(mol*K)

/**
 * Standard Packaging Container-Closure Moisture Transmission Factors
 */
export const PACKAGING_FACTORS = {
  glass_hermetic: {
    label: "USP Type I Amber Glass Ampoule/Vial (Hermetic)",
    moistureTransmission: 0.01,
    lightProtection: 1.0, // 100% light block
    desc: "Hermetically sealed glass; zero moisture ingress and complete UV/visible light shielding.",
  },
  alu_alu_blister: {
    label: "Aluminium / Aluminium Blister Foil (Impermeable)",
    moistureTransmission: 0.03,
    lightProtection: 1.0,
    desc: "Impermeable cold-formed aluminum barrier; exceptional protection against humidity and light.",
  },
  hdpe_induction: {
    label: "HDPE Bottle with Induction Foil Seal",
    moistureTransmission: 0.15,
    lightProtection: 0.85,
    desc: "High-density polyethylene container; low moisture vapor transmission with desiccant protection.",
  },
  pvc_blister: {
    label: "PVC / PVDC Standard Blister Strip",
    moistureTransmission: 0.55,
    lightProtection: 0.25,
    desc: "Semi-permeable plastic blister; allows moderate moisture transmission over extended horizons.",
  },
  unprotected_open: {
    label: "Unprotected Exposure (Open Ambient Air)",
    moistureTransmission: 1.0,
    lightProtection: 0.0,
    desc: "Direct environmental exposure; 100% moisture vapor and ambient light transmission.",
  },
};

/**
 * Curated Database of Chemical Structures for Instant Offline Identification
 */
export const KNOWN_STRUCTURES = {
  aspirin: {
    name: "Aspirin (Acetylsalicylic Acid)",
    smiles: "CC(=O)Oc1ccccc1C(=O)O",
    formula: "C9H8O4",
    mw: 180.16,
    cas: "50-78-2",
    cid: 2244,
    class: "Analgesic / Antiplatelet NSAID",
    optimumPh: "2.5 – 3.5",
    storageStatement: "Store at 20°C to 25°C (68°F to 77°F). Protect from moisture and elevated temperatures.",
  },
  paracetamol: {
    name: "Paracetamol (Acetaminophen)",
    smiles: "CC(=O)Nc1ccc(O)cc1",
    formula: "C8H9NO2",
    mw: 151.16,
    cas: "103-90-2",
    cid: 1983,
    class: "Aniline Analgesic / Antipyretic",
    optimumPh: "5.5 – 6.5",
    storageStatement: "Store at 20°C to 25°C. Avoid excessive heat (>40°C) and moisture. Do not freeze suspensions.",
  },
  ibuprofen: {
    name: "Ibuprofen",
    smiles: "CC(C)Cc1ccc(cc1)C(C)C(=O)O",
    formula: "C13H18O2",
    mw: 206.28,
    cas: "15687-27-1",
    cid: 3672,
    class: "Propionic Acid NSAID",
    optimumPh: "7.0",
    storageStatement: "Store at 20°C to 25°C. Dispense in tight, light-resistant container.",
  },
  epinephrine: {
    name: "Epinephrine (Adrenaline)",
    smiles: "CNC[C@H](O)c1ccc(O)c(O)c1",
    formula: "C9H13NO3",
    mw: 183.20,
    cas: "51-43-4",
    cid: 5816,
    class: "Catecholamine Vasopressor & Inotrope",
    optimumPh: "3.0 – 3.8",
    storageStatement: "Store at 20°C to 25°C. Protect from light. Do not refrigerate or freeze. Discard if pink/brown.",
  },
  nitroglycerin: {
    name: "Nitroglycerin (Glyceryl Trinitrate)",
    smiles: "C(C(CO[N+](=O)[O-])O[N+](=O)[O-])O[N+](=O)[O-]",
    formula: "C3H5N3O9",
    mw: 227.09,
    cas: "55-63-0",
    cid: 4510,
    class: "Organic Nitrate Vasodilator",
    optimumPh: "4.0",
    storageStatement: "Store in original amber glass bottle with tightly sealed metal screw cap. Protect from PVC plastics.",
  },
  penicillin_g: {
    name: "Penicillin G (Benzylpenicillin)",
    smiles: "CC1(C(N2C(S1)C(C2=O)NC(=O)Cc3ccccc3)C(=O)O)C",
    formula: "C16H18N2O4S",
    mw: 334.39,
    cas: "61-33-6",
    cid: 5904,
    class: "Beta-Lactam Antibiotic",
    optimumPh: "6.0 – 6.8",
    storageStatement: "Store dry powder at 20°C to 25°C. Reconstituted aqueous solution must be refrigerated at 2°C to 8°C (max 7 days).",
  },
  amoxicillin: {
    name: "Amoxicillin Trihydrate",
    smiles: "CC1(C(N2C(S1)C(C2=O)NC(=O)C(c3ccc(cc3)O)N)C(=O)O)C",
    formula: "C16H19N3O5S",
    mw: 365.40,
    cas: "26787-78-0",
    cid: 33613,
    class: "Aminopenicillin Antibiotic",
    optimumPh: "4.5 – 6.0",
    storageStatement: "Store dry powder at 20°C to 25°C. Reconstituted oral suspension requires refrigeration (2°C–8°C) for 14 days.",
  },
  cefotaxime: {
    name: "Cefotaxime Sodium",
    smiles: "CC(=O)OCC1=C(N2C(C(C2=O)NC(=O)C(=NOC)c3csc(n3)N)SC1)C(=O)O",
    formula: "C16H17N5O7S2",
    mw: 455.47,
    cas: "63527-52-6",
    cid: 5479532,
    class: "3rd-Gen Cephalosporin Antibiotic",
    optimumPh: "5.0 – 6.5",
    storageStatement: "Protect from light. Store dry powder below 25°C. Solution stable at 2°C–8°C for 24 hours.",
  },
  nifedipine: {
    name: "Nifedipine",
    smiles: "COC(=O)C1=C(C)NC(C)=C(C1c2ccccc2[N+](=O)[O-])C(=O)OC",
    formula: "C17H18N2O6",
    mw: 346.33,
    cas: "21829-25-4",
    cid: 4485,
    class: "Dihydropyridine Calcium Channel Blocker",
    optimumPh: "6.5 – 7.5",
    storageStatement: "Extremely photosensitive! Store in tight, light-resistant container at 20°C to 25°C. Protect from UV exposure.",
  },
  omeprazole: {
    name: "Omeprazole",
    smiles: "COc1ccc2[nH]c(nc2c1)S(=O)Cc3ncc(c(c3C)OC)C",
    formula: "C17H19N3O3S",
    mw: 345.42,
    cas: "73590-58-6",
    cid: 4594,
    class: "Proton Pump Inhibitor (Sulfinyl Benzimidazole)",
    optimumPh: "9.0 – 11.0 (alkaline stabilization)",
    storageStatement: "Store in tight container with desiccant at 20°C to 25°C. Protect from moisture and acid-catalyzed degradation.",
  },
  voceryq: {
    name: "Voceryq (Doruxapapogene Ralaplasmid & Lalikinogene Sifuplasmid)",
    smiles: "[DNA-Plasmid-HPV6-11-IL12-Biologic]",
    formula: "Nucleic Acid Heteropolymer (Circular Double-Stranded DNA)",
    mw: 3200000.0,
    cas: "2892976-18-2",
    cid: 0,
    class: "Plasmid DNA Immunotherapy / Biologic",
    optimumPh: "7.5 – 8.0",
    storageStatement: "Store refrigerated at 2°C to 8°C (36°F to 46°F) in original carton. Protect from light. DO NOT FREEZE.",
  },
  semaglutide: {
    name: "Semaglutide (Ozempic / Wegovy)",
    smiles: "[GLP-1-Peptide-Polypeptide-C20-Diacid]",
    formula: "C187H291N45O59",
    mw: 4113.6,
    cas: "910463-68-2",
    cid: 56843331,
    class: "GLP-1 Receptor Agonist Polypeptide",
    optimumPh: "7.4",
    storageStatement: "Store refrigerated at 2°C to 8°C. After first use, stable up to 56 days at 15°C to 30°C or refrigerated. Protect from light.",
  },
  tirzepatide: {
    name: "Tirzepatide (Mounjaro / Zepbound)",
    smiles: "[GIP-GLP1-Dual-Agonist-39aa-Peptide]",
    formula: "C225H348N48O68",
    mw: 4813.5,
    cas: "2023788-19-2",
    cid: 156588324,
    class: "Dual GIP and GLP-1 Receptor Agonist Peptide",
    optimumPh: "7.0",
    storageStatement: "Store refrigerated at 2°C to 8°C in original carton. May be stored unrefrigerated up to 30°C for 21 days.",
  },
  polysorbate80: {
    name: "Polysorbate 80 (Tween 80)",
    smiles: "CCCCCCCC/C=C\\CCCCCCCC(=O)OCC(O)CO",
    formula: "C64H124O26",
    mw: 1310.0,
    cas: "9005-65-6",
    cid: 5281955,
    class: "Non-Ionic Polyoxyethylene Surfactant & Emulsifier (HLB 15.0)",
    optimumPh: "6.0 – 8.0",
    storageStatement: "Store in tightly sealed container protected from light and air. Subject to auto-oxidation generating reactive alkyl peroxides.",
  },
  span80: {
    name: "Sorbitan Monooleate (Span 80)",
    smiles: "CCCCCCCC/C=C\\CCCCCCCC(=O)OCC1C(C(C(O1)O)O)O",
    formula: "C24H44O6",
    mw: 428.6,
    cas: "1338-43-8",
    cid: 9920342,
    class: "Lipophilic Non-Ionic Surfactant (HLB 4.3 / W/O Emulsifier)",
    optimumPh: "6.0 – 8.0",
    storageStatement: "Store at controlled room temperature 20°C to 25°C. Protect from moisture and excessive heat.",
  },
  sodium_lauryl_sulfate: {
    name: "Sodium Lauryl Sulfate (SLS / SDS)",
    smiles: "CCCCCCCCCCCCOS(=O)(=O)[O-].[Na+]",
    formula: "C12H25NaO4S",
    mw: 288.38,
    cas: "151-21-3",
    cid: 3423265,
    class: "Anionic Wetting Agent & Detergent Surfactant (HLB 40.0)",
    optimumPh: "6.5 – 7.5",
    storageStatement: "Store in well-closed containers in a cool, dry place.",
  },
  dppc: {
    name: "Colfosceril Palmitate (DPPC / Alveolar Pulmonary Surfactant)",
    smiles: "CCCCCCCCCCCCCCCC(=O)OCC(COP(=O)([O-])OCC[N+](C)(C)C)OC(=O)CCCCCCCCCCCCCCC",
    formula: "C40H80NO8P",
    mw: 734.0,
    cas: "63-89-8",
    cid: 23673752,
    class: "Endogenous Lung Zwitterionic Phospholipid Surfactant",
    optimumPh: "6.8 – 7.4",
    storageStatement: "Refrigerate at 2°C to 8°C. Essential for reducing alveolar surface tension (Laplace law) preventing atelectasis in neonatal RDS.",
  },
  poractant_alfa: {
    name: "Poractant Alfa (Curosurf)",
    smiles: "CCCCCCCCCCCCCCCC(=O)OCC(COP(=O)([O-])OCC[N+](C)(C)C)OC(=O)CCCCCCCCCCCCCCC",
    formula: "Porcine Lung Extract (Phospholipids + SP-B / SP-C)",
    mw: 734.0,
    cas: "129069-19-8",
    cid: 0,
    class: "Natural Porcine Pulmonary Surfactant (Neonatal RDS)",
    optimumPh: "6.2 – 7.0",
    storageStatement: "Refrigerate at 2°C to 8°C (36°F to 46°F). Protect from light. Do not shake. Warm to room temperature before intratracheal instillation.",
  },
  beractant: {
    name: "Beractant (Survanta)",
    smiles: "CCCCCCCCCCCCCCCC(=O)OCC(COP(=O)([O-])OCC[N+](C)(C)C)OC(=O)CCCCCCCCCCCCCCC",
    formula: "Bovine Lung Extract (DPPC + SP-B / SP-C)",
    mw: 734.0,
    cas: "108778-82-1",
    cid: 0,
    class: "Modified Bovine Lung Extract Pulmonary Surfactant",
    optimumPh: "6.5 – 7.5",
    storageStatement: "Store refrigerated at 2°C to 8°C (36°F to 46°F). Protect from light. Administer intratracheally.",
  },
  poloxamer407: {
    name: "Poloxamer 407 (Pluronic F-127)",
    smiles: "CC(CO)O.CCO",
    formula: "HO(C2H4O)a(C3H6O)b(C2H4O)aH",
    mw: 12600.0,
    cas: "9003-11-6",
    cid: 24751,
    class: "Non-Ionic Polyoxyethylene-Polyoxypropylene Block Copolymer (HLB 22.0)",
    optimumPh: "6.0 – 7.4",
    storageStatement: "Store at room temperature in a tightly closed container. Forms thermoreversible hydrogels.",
  },
};

// Merge all chemical structures into KNOWN_STRUCTURES
for (const [k, s] of Object.entries(DRUG_STRUCTURES)) {
  if (!KNOWN_STRUCTURES[k]) {
    KNOWN_STRUCTURES[k] = {
      name: k.charAt(0).toUpperCase() + k.slice(1),
      smiles: s.smiles,
      formula: s.formula,
      mw: s.mw,
      cas: "",
      cid: s.cid,
      class: "Pharmaceutical Drug Active API",
      optimumPh: "5.5 – 7.0",
      storageStatement: "Store per USP controlled room temperature (20°C to 25°C).",
    };
  }
}

/**
 * Chemical Functional Group & Degradation Reaction Analyzer
 * Evaluates the molecule for all primary pharmaceutical degradation pathways.
 */
export function analyzeDegradationPathways(molInfo) {
  const smiles = (molInfo.smiles || "").trim();
  const name = (molInfo.name || "").toLowerCase();
  const cls = (molInfo.class || "").toLowerCase();
  const pathways = [];

  // Helper flags
  const isBiologic =
    /plasmid|dna|rna|protein|peptide|mab|cept|voceryq|semaglutide|tirzepatide|insulin|antibody/i.test(
      name + " " + cls + " " + smiles
    );

  // 1. Beta-Lactam Ring Hydrolysis
  if (
    /C2=O.*NC|N2C\(S1\)|c3csc\(n3\)N|penicillin|cephalosporin|cef|amoxicillin|ampicillin|meropenem|carbapenem/i.test(
      smiles + " " + name
    )
  ) {
    pathways.push({
      id: "beta_lactam_hydrolysis",
      title: "$\beta$-Lactam Ring Nucleophilic Opening",
      category: "Hydrolysis",
      severity: "critical",
      substructure: "Strained 4-membered cyclic amide ($\beta$-lactam ring)",
      mechanism:
        "Severe internal ring strain (>105 kJ/mol) promotes spontaneous nucleophilic attack by water or hydroxide on the $\beta$-lactam carbonyl. Ring opening releases inactive penicilloic/cephalosporoic acids which form antigenic hapten-protein conjugates.",
      impurities: [
        "Penicilloic acid / Cephalosporoic acid",
        "Penilloic acid degradants",
        "Polymeric hapten conjugates",
      ],
      catalysts: [
        "Hydroxide ions (pH > 8.0)",
        "Hydronium ions (pH < 4.0)",
        "Ambient humidity / moisture",
        "Polyvalent metal ions (Cu²⁺, Zn²⁺)",
      ],
      ea: 82.5,
      k25: 0.0035,
      moistureFactor: 0.035,
      optimumPh: "5.5 – 6.5 (tightly buffered)",
      ichMitigation:
        "Supply strictly as dry crystalline or lyophilized powder for reconstitution. Following reconstitution with sterile water, immediately store at 2°C to 8°C for no longer than 7 to 14 days.",
      photostability: "Moderate photostability; standard carton protection sufficient.",
    });
  }

  // 2. Ester Solvolysis & Hydrolysis
  if (
    /C\(=O\)O[C,c]|Oc1ccccc1C\(=O\)O|aspirin|salicylate|succinate|ester|acetate|valerate|propionate/i.test(
      smiles + " " + name
    ) &&
    !pathways.some((p) => p.id === "beta_lactam_hydrolysis")
  ) {
    pathways.push({
      id: "ester_hydrolysis",
      title: "Ester Bond Solvolytic Cleavage",
      category: "Hydrolysis",
      severity: "high",
      substructure: "Carboxylic ester linkage (R-COO-R')",
      mechanism:
        "Base-catalyzed or acid-catalyzed nucleophilic attack on the ester carbonyl carbon cleaves the acyl-oxygen bond, yielding free carboxylic acid and alcohol moieties. Strongly accelerated at alkaline pH ($k_{OH^-} \\gg k_{H^+}$).",
      impurities: [
        "Free Salicylic Acid (USP impurity limit < 0.15%)",
        "Acetic acid vapor",
        "Hydrolyzed alcohol congeners",
      ],
      catalysts: [
        "Hydroxide ions (alkaline pH > 7.0)",
        "High relative humidity (>60% RH)",
        "Thermal stress (>30°C)",
        "Alkaline excipients (e.g. Magnesium Stearate)",
      ],
      ea: 68.2,
      k25: 0.0025,
      moistureFactor: 0.028,
      optimumPh: "2.5 – 3.5 (acidic minimum)",
      ichMitigation:
        "Maintain dry state formulation with moisture-barrier packaging (Alu-Alu blister or Type I glass with molecular sieve desiccant). If liquid, buffer at pH 2.5–3.5.",
      photostability: "Generally photostable in amber glass containers.",
    });
  }

  // 3. Amide & Peptide Bond Hydrolysis
  if (
    /C\(=O\)N|paracetamol|acetaminophen|lidocaine|bupivacaine|peptide|glutide/i.test(
      smiles + " " + name
    ) &&
    !pathways.some((p) => p.id === "beta_lactam_hydrolysis")
  ) {
    pathways.push({
      id: "amide_hydrolysis",
      title: "Amide / Peptidic Bond Hydrolytic Cleavage",
      category: "Hydrolysis",
      severity: "moderate",
      substructure: "Carbonyl amide linkage (R-CO-NH-R')",
      mechanism:
        "Hydrolysis of resonance-stabilized amide bond yields free carboxylic acid and amine. Slower than esters under ambient conditions, but undergoes pronounced accelerated breakdown at temperatures exceeding 40°C or under extreme pH conditions.",
      impurities: [
        "4-Aminophenol (toxic nephrotoxic impurity in Paracetamol)",
        "Free aromatic/aliphatic amine degradants",
        "Carboxylic acid cleavage products",
      ],
      catalysts: [
        "Elevated temperature (>40°C accelerated ICH stress)",
        "Extreme acidic (pH < 2) or basic (pH > 9) environments",
        "Trace moisture condensation",
      ],
      ea: 76.0,
      k25: 0.00018,
      moistureFactor: 0.015,
      optimumPh: "5.5 – 6.5",
      ichMitigation:
        "Protect against extreme heat excursions; formulate in neutral physiological buffer; prevent storage above 25°C.",
      photostability: "Protect from light to prevent dark chromophore formation.",
    });
  }

  // 4. Catechol & Phenolic Auto-Oxidation
  if (
    /c1c\(O\)c\(O\)ccc1|c\(O\)c\(O\)|c1ccc\(O\)cc1|epinephrine|norepinephrine|dopamine|phenylephrine|morphine/i.test(
      smiles + " " + name
    )
  ) {
    pathways.push({
      id: "catechol_oxidation",
      title: "Phenolic & Catechol Free-Radical Auto-Oxidation",
      category: "Oxidation",
      severity: "critical",
      substructure: "Ortho-diphenol (catechol) or activated phenolic ring",
      mechanism:
        "Trace transition metals (Fe³⁺, Cu²⁺) catalyze electron transfer to molecular oxygen, generating semiquinone free radicals and highly reactive ortho-quinones. Further cyclization and polymerization yield colored adrenochrome and melanin-like chromophores.",
      impurities: [
        "Adrenochrome (pink/brown pigment)",
        "Ortho-benzoquinone intermediates",
        "Polyphenolic insoluble polymers",
      ],
      catalysts: [
        "Atmospheric molecular oxygen (O₂)",
        "Trace polyvalent transition metal ions (Fe³⁺, Cu²⁺)",
        "Alkaline pH (deprotonated phenolate oxidizes 1000× faster)",
        "Ambient light radiation",
      ],
      ea: 62.0,
      k25: 0.0016,
      moistureFactor: 0.012,
      optimumPh: "3.0 – 3.8",
      ichMitigation:
        "Add sacrificial oxygen scavenger antioxidant (Sodium Metabisulfite 0.1% or Ascorbic Acid), transition metal chelator (Disodium Edetate EDTA 0.05%), purge container headspace with high-purity Nitrogen (N₂), and package in USP Type I Amber Glass Ampoules.",
      photostability: "Highly photosensitive! Mandatory light-shielded packaging.",
    });
  }

  // 5. Thioether / Sulfide Oxidation
  if (/\[C,c\]S\[C,c\]|S\(=O\)|omeprazole|pantoprazole|cimetidine|methionine/i.test(smiles + " " + name)) {
    pathways.push({
      id: "sulfide_oxidation",
      title: "Thioether Sulfoxide / Sulfone Oxidation",
      category: "Oxidation",
      severity: "high",
      substructure: "Aliphatic or aromatic thioether / sulfinyl bridge",
      mechanism:
        "Electrophilic attack by hydroperoxides or atmospheric oxygen converts the sulfide into a sulfoxide ($R-SO-R'$), followed by secondary oxidation to sulfone ($R-SO_2-R'$). In proton pump inhibitors, acid catalysis leads to yellow-red spiro-adduct decomposition.",
      impurities: [
        "Omeprazole Sulfone (USP Impurity C)",
        "Omeprazole N-oxide",
        "Yellow/purple colored sulfide oligomers",
      ],
      catalysts: [
        "Hydroperoxide impurities from excipients (PVP, PEG, Polysorbates)",
        "Acidic ambient moisture (pH < 7.0)",
        "Elevated temperature",
      ],
      ea: 70.0,
      k25: 0.0008,
      moistureFactor: 0.02,
      optimumPh: "9.0 – 11.0 (alkaline enteric stabilization)",
      ichMitigation:
        "Formulate with alkaline core excipients (Meglumine, Sodium Carbonate), apply enteric polymer coating to bypass gastric acid, and use low-peroxide grade excipients.",
      photostability: "Photolabile; dispense in amber glass or opaque blisters.",
    });
  }

  // 6. Photodegradation & Photolysis (ICH Q1B)
  if (
    /\[N\+\]\(=O\)\[O-\]|nifedipine|nitroprusside|ketorolac|chlorpromazine|ciprofloxacin|diclofenac/i.test(
      smiles + " " + name
    )
  ) {
    pathways.push({
      id: "ich_q1b_photolysis",
      title: "ICH Q1B Photolytic Decarboxylation & Nitrosation",
      category: "Photolysis",
      severity: "critical",
      substructure: "Conjugated photosensitive chromophore (nitroaromatic / dihydropyridine / phenothiazine)",
      mechanism:
        "Direct absorption of UV and blue visible light (300–450 nm) promotes electrons to triplet excited states. In dihydropyridines (e.g. Nifedipine), instantaneous disproportionation generates the inactive nitrosopyridine derivative with complete loss of vasodilator efficacy within minutes of direct light exposure.",
      impurities: [
        "Nitrosopyridine derivative (ICH Q1B principal degradant)",
        "Photodimerization adducts",
        "Free radical reactive oxygen species (ROS)",
      ],
      catalysts: [
        "ICH Q1B near-UV energy (≥ 200 W·hr/m²)",
        "Visible light exposure (≥ 1.2 million lux·hours)",
        "Transparent glass or clear plastic containers",
      ],
      ea: 48.0,
      k25: 0.0042,
      moistureFactor: 0.008,
      optimumPh: "6.5 – 7.5",
      ichMitigation:
        "Primary container must be light-impermeable (USP Type I Amber Glass, Aluminum Foil Wrap, or opaque Alu-Alu blister). Secondary opaque carton required during storage and hospital ward handling.",
      photostability: "FAILS ICH Q1B Option 1 direct light exposure. Strict light shielding mandatory.",
    });
  }

  // 7. Biologic Macromolecule / Plasmid DNA Scission & Aggregation
  if (isBiologic) {
    pathways.push({
      id: "biologic_macromolecule_degradation",
      title: "Plasmid DNA Topological Scission, Deamidation & Sub-Visible Aggregation",
      category: "Biologic Physical & Chemical Degradation",
      severity: "critical",
      substructure: "Circular supercoiled plasmid DNA / quaternary protein polypeptide",
      mechanism:
        "Hydrolytic depurination of the phosphodiester backbone causes single-strand breaks converting active supercoiled plasmid isoforms into open-circular and linear inactive forms. Proteins undergo Asparagine (Asn) deamidation to isoaspartate, Methionine oxidation, and thermal hydrophobic unfolding that triggers sub-visible particulate aggregation.",
      impurities: [
        "Open-circular (nicked) plasmid DNA",
        "Linearized plasmid DNA fragments",
        "Isoaspartyl deamidated peptide variants",
        "High-molecular-weight particulate aggregates (>10 µm)",
      ],
      catalysts: [
        "Elevated temperature excursions (>8°C)",
        "Freeze-thaw thermal stress cycles (causes cryo-concentration and shearing)",
        "Vigorous shaking or shear stress at air-water interfaces",
        "Acidic pH (< 7.0) promoting rapid depurination",
      ],
      ea: 95.0,
      k25: 0.008,
      moistureFactor: 0.01,
      optimumPh: "7.5 – 8.0 (buffered physiological solution)",
      ichMitigation:
        "Maintain uninterrupted refrigerated cold chain at 2°C to 8°C (36°F to 46°F). DO NOT FREEZE. Formulate with non-ionic surfactant (Polysorbate 20/80) to eliminate surface-induced aggregation. Protect from light in original outer carton.",
      photostability: "Light-sensitive nucleic acid / protein; store in original carton.",
    });
  }

  // 8. General Arrhenius Hydrolytic & Thermal Baseline
  if (pathways.length === 0) {
    pathways.push({
      id: "general_thermal_degradation",
      title: "General Arrhenius Thermal & Solvolytic Breakdown",
      category: "Thermal / Solvolytic",
      severity: "moderate",
      substructure: "Organic active pharmaceutical ingredient core",
      mechanism:
        "Spontaneous chemical breakdown following pseudo-first order Arrhenius temperature kinetics. Degradation rate approximately doubles for every 10°C temperature elevation ($Q_{10} \\approx 2.0\\text{--}2.5$).",
      impurities: [
        "Unspecified organic degradation impurities",
        "Oxidative cleavage products",
      ],
      catalysts: [
        "Elevated temperature (>30°C)",
        "Ambient humidity (>60% RH)",
        "Extended storage duration",
      ],
      ea: 72.0,
      k25: 0.00025,
      moistureFactor: 0.018,
      optimumPh: "6.0 – 7.5",
      ichMitigation:
        "Store at Controlled Room Temperature (20°C to 25°C). Protect from moisture and excessive thermal excursions.",
      photostability: "Standard USP tight, light-resistant container.",
    });
  }

  return pathways;
}

/**
 * Universal Parser for Ingested Drug Identifiers, SMILES, and Uploaded Files
 */
export function parseUploadedStructure(content, fileName = "") {
  const trimmed = content.trim();

  // 1. Direct match with Known Curated Drug Database
  const lowerContent = trimmed.toLowerCase();
  for (const [key, drug] of Object.entries(KNOWN_STRUCTURES)) {
    if (
      lowerContent === key ||
      lowerContent === drug.name.toLowerCase() ||
      (drug.cas && drug.cas.trim().length >= 4 && lowerContent.includes(drug.cas.toLowerCase())) ||
      (drug.cid && lowerContent === String(drug.cid)) ||
      lowerContent === drug.smiles.toLowerCase()
    ) {
      return {
        success: true,
        source: "known_database",
        key,
        name: drug.name,
        smiles: drug.smiles,
        formula: drug.formula,
        mw: drug.mw,
        cas: drug.cas,
        cid: drug.cid,
        class: drug.class,
        optimumPh: drug.optimumPh,
        storageStatement: drug.storageStatement,
      };
    }
  }

  // 2. SDF / MOL file format detection
  if (trimmed.includes("M  END") || fileName.endsWith(".mol") || fileName.endsWith(".sdf")) {
    const lines = trimmed.split("\n");
    const title = lines[0]?.trim() || fileName.replace(/\.[^/.]+$/, "");
    let formula = "C_x H_y O_z";
    let estMw = 250.0;

    // Parse counts line (line 4 in V2000)
    for (let i = 0; i < Math.min(lines.length, 10); i++) {
      if (lines[i].includes("V2000")) {
        const parts = lines[i].trim().split(/\s+/);
        const numAtoms = parseInt(parts[0], 10) || 20;
        estMw = numAtoms * 12.5;
        formula = `Polyatomic (~${numAtoms} atoms)`;
        break;
      }
    }

    return {
      success: true,
      source: "mol_sdf_file",
      name: title,
      smiles: "[Uploaded-Molfile-Structure]",
      formula,
      mw: Math.round(estMw * 10) / 10,
      class: "Uploaded Chemical Structure (MOL/SDF)",
      optimumPh: "6.0 – 7.5",
      storageStatement: "Store per USP <659> Packaging and Storage Requirements for Controlled Room Temperature.",
    };
  }

  // 3. PDB format detection
  if (trimmed.startsWith("HEADER") || trimmed.includes("ATOM  ") || fileName.endsWith(".pdb")) {
    const lines = trimmed.split("\n");
    let compnd = fileName.replace(/\.[^/.]+$/, "");
    for (const l of lines.slice(0, 30)) {
      if (l.startsWith("COMPND")) {
        compnd = l.replace(/^COMPND\s+/, "").trim();
        break;
      }
    }
    return {
      success: true,
      source: "pdb_macromolecule",
      name: compnd,
      smiles: "[PDB-Crystallographic-Model]",
      formula: "Biomacromolecule",
      mw: 28500.0,
      class: "Biomacromolecule / Protein Crystal",
      optimumPh: "7.0 – 7.5",
      storageStatement: "Refrigerate at 2°C to 8°C. Do not freeze.",
    };
  }

  // 4. SMILES / InChI String detection
  if (
    /^[A-Za-z0-9@+\-\[\]\(\)\\\/%=#$:.]+$/.test(trimmed) &&
    (trimmed.includes("C") || trimmed.includes("c") || trimmed.includes("N") || trimmed.includes("O"))
  ) {
    // Estimate formula & MW from SMILES
    const carbonCount = (trimmed.match(/c/gi) || []).length;
    const oxygenCount = (trimmed.match(/o/gi) || []).length;
    const nitrogenCount = (trimmed.match(/n/gi) || []).length;
    const sulfurCount = (trimmed.match(/s/gi) || []).length;
    const estMw = Math.max(120, carbonCount * 12 + oxygenCount * 16 + nitrogenCount * 14 + sulfurCount * 32 + 10);

    return {
      success: true,
      source: "smiles_string",
      name: `Candidate Structure (${trimmed.slice(0, 16)}...)`,
      smiles: trimmed,
      formula: `C${carbonCount || 8}H${(carbonCount || 8) + 2}O${oxygenCount || 2}N${nitrogenCount || 1}`,
      mw: Math.round(estMw * 10) / 10,
      class: "Synthetic Chemical Entity",
      optimumPh: "6.0 – 7.5",
      storageStatement: "Store in tightly closed container at 20°C to 25°C. Protect from moisture.",
    };
  }

  // 5. Generic / Chemical Name search query
  return {
    success: true,
    source: "name_query",
    name: trimmed.charAt(0).toUpperCase() + trimmed.slice(1),
    smiles: trimmed,
    formula: "Empirical Formula Pending",
    mw: 250.0,
    class: "Pharmaceutical Entity",
    optimumPh: "6.0 – 7.5",
    storageStatement: "Store per USP <659> Packaging and Storage Requirements for Controlled Room Temperature.",
  };
}

/**
 * Quantitative Arrhenius & Peck-Guenther Humidity Exponential Decay Solver
 */
export function computeICHStabilityData(params) {
  const {
    k25 = 0.0025,
    ea = 68.2, // kJ/mol
    order = "1",
    c0 = 100.0, // %
    tempC = 25.0,
    rh = 60.0, // %
    packagingKey = "glass_hermetic",
    ph = 7.0,
    optimumPhVal = 7.0,
    evalDays = 365,
    moistureSensitivity = 0.025,
  } = params;

  const pkg = PACKAGING_FACTORS[packagingKey] || PACKAGING_FACTORS.glass_hermetic;
  const effectiveRh = rh * pkg.moistureTransmission;

  // Temperature Arrhenius Factor
  const tRefK = 273.15 + 25.0;
  const tCurrentK = 273.15 + tempC;
  const eaJoules = ea * 1000.0;
  const tempRatio = Math.exp((-eaJoules / R_GAS) * (1.0 / tCurrentK - 1.0 / tRefK));

  // Peck-Guenther Moisture Coupling: ln(k) = ln(k_ref) + B * (RH_eff - 60)
  const humidityRatio = Math.exp(moistureSensitivity * (effectiveRh - 60.0 * pkg.moistureTransmission));

  // pH-Rate Catalysis Factor (V-shaped log-k vs pH curve)
  const phDiff = Math.abs(ph - optimumPhVal);
  const phFactor = Math.pow(10, Math.min(2.0, phDiff * 0.35));

  // Current Rate Constant
  const kEffective = Math.max(0.000001, k25 * tempRatio * humidityRatio * phFactor);

  // Shelf-Life t90 (time until 90% label claim remaining)
  let t90Days = 0;
  let t50Days = 0;
  if (order === "0") {
    t90Days = (0.10 * c0) / kEffective;
    t50Days = (0.50 * c0) / kEffective;
  } else if (order === "2") {
    t90Days = 1.0 / (9.0 * c0 * kEffective);
    t50Days = 1.0 / (c0 * kEffective);
  } else {
    // 1st order: ln(1/0.9) = 0.1053605
    t90Days = 0.1053605 / kEffective;
    t50Days = Math.LN2 / kEffective;
  }

  // Potency at Evaluation Duration
  let remainingPotency = 0;
  if (order === "0") {
    remainingPotency = Math.max(0, c0 - kEffective * evalDays);
  } else if (order === "2") {
    remainingPotency = c0 / (1.0 + kEffective * c0 * evalDays);
  } else {
    remainingPotency = c0 * Math.exp(-kEffective * evalDays);
  }

  // Arrhenius Q10 temperature coefficient
  const kPlus10 = k25 * Math.exp((-eaJoules / R_GAS) * (1.0 / (tCurrentK + 10.0) - 1.0 / tRefK));
  const q10 = kPlus10 / (k25 * tempRatio || 1.0);

  // Standard ICH Testing Matrix
  const ichConditions = [
    {
      code: "ICH_FREEZER",
      name: "USP Freezer / Deep Storage",
      temp: -20,
      rh: 0,
      spec: "ICH Q1A Drug Substance (Freezer)",
      guideline: "$-20^\\circ\\text{C} \\pm 5^\\circ\\text{C}$",
    },
    {
      code: "ICH_REFRIG",
      name: "Refrigerated (Cold Chain)",
      temp: 5,
      rh: 0,
      spec: "ICH Q1A Refrigerated Products",
      guideline: "$5^\\circ\\text{C} \\pm 3^\\circ\\text{C}$",
    },
    {
      code: "ICH_CRT",
      name: "ICH Long-Term (Controlled Room Temp)",
      temp: 25,
      rh: 60,
      spec: "ICH Q1A Long-Term CRT Zone II",
      guideline: "$25^\\circ\\text{C} \\pm 2^\\circ\\text{C} / 60\\% \\text{ RH} \\pm 5\\%$",
    },
    {
      code: "ICH_INTERMEDIATE",
      name: "ICH Intermediate Storage",
      temp: 30,
      rh: 65,
      spec: "ICH Q1A Intermediate / Zone IVa",
      guideline: "$30^\\circ\\text{C} \\pm 2^\\circ\\text{C} / 65\\% \\text{ RH} \\pm 5\\%$",
    },
    {
      code: "ICH_ACCELERATED",
      name: "ICH Accelerated Stress Testing",
      temp: 40,
      rh: 75,
      spec: "ICH Q1A Accelerated Testing (6 mo)",
      guideline: "$40^\\circ\\text{C} \\pm 2^\\circ\\text{C} / 75\\% \\text{ RH} \\pm 5\\%$",
    },
    {
      code: "ICH_STRESS",
      name: "Extreme Thermal Stress Spike",
      temp: 50,
      rh: 75,
      spec: "ICH Thermal Stress Exploration",
      guideline: "$50^\\circ\\text{C} / 75\\% \\text{ RH}$",
    },
  ];

  const ichMatrix = ichConditions.map((cond) => {
    const tK = 273.15 + cond.temp;
    const tRatio = Math.exp((-eaJoules / R_GAS) * (1.0 / tK - 1.0 / tRefK));
    const rhEff = cond.rh * pkg.moistureTransmission;
    const rhRatio = Math.exp(moistureSensitivity * (rhEff - 60.0 * pkg.moistureTransmission));
    const kCond = Math.max(0.000001, k25 * tRatio * rhRatio);

    let t90Cond = 0;
    if (order === "0") t90Cond = (0.10 * c0) / kCond;
    else if (order === "2") t90Cond = 1.0 / (9.0 * c0 * kCond);
    else t90Cond = 0.1053605 / kCond;

    return {
      ...cond,
      k: kCond,
      t90Days: t90Cond,
      relativeRate: kCond / k25,
      potencyAt180d: order === "1" ? c0 * Math.exp(-kCond * 180) : Math.max(0, c0 - kCond * 180),
    };
  });

  return {
    kEffective,
    t90Days,
    t50Days,
    remainingPotency,
    q10,
    ichMatrix,
    packaging: pkg,
    effectiveRh,
    tempRatio,
    humidityRatio,
    phFactor,
  };
}
