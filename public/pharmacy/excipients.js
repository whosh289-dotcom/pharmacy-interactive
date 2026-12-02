/**
 * 07 — Pharmaceutics & Compounding / Clinical Pharmacy
 * Drug–Excipient Compatibility & Incompatibility Matrix
 * Evaluates chemical, physical, and biopharmaceutical interactions between APIs and pharmaceutical excipients.
 */

import { esc, selectField, fmt } from "./ui.js";

import {
  renderStructureUploadBar,
  bindStructureUpload,
  renderVisualStructureSvg,
} from "./engine/structure_uploader.js";

export const EXCIPIENT_CATEGORIES = [
  { id: "all", label: "All Excipients" },
  { id: "diluent", label: "Diluents & Fillers" },
  { id: "lubricant", label: "Lubricants & Glidants" },
  { id: "binder", label: "Binders & Polymers" },
  { id: "disintegrant", label: "Disintegrants" },
  { id: "surfactant", label: "Surfactants & Solubilizers" },
  { id: "buffer_acidulant", label: "Buffers, Acidulants & Alkalizers" },
  { id: "antioxidant_chelator", label: "Antioxidants & Chelators" },
  { id: "preservative", label: "Preservatives" },
];

export const EXCIPIENTS_DATA = {
  // --- Diluents & Fillers ---
  lactose_mono: {
    id: "lactose_mono",
    name: "Lactose Monohydrate",
    cat: "diluent",
    role: "Diluent / Filler",
    chem: "Reducing disaccharide (glucose + galactose) with an active hemiacetal / formyl group capable of mutarotation into open-chain aldehyde.",
    prop: "Low hygroscopicity, excellent compressibility. Highly incompatible with primary and secondary amines.",
    formula: "C12H22O11 · H2O",
    mw: 360.31,
    cas: "64044-51-5",
    smiles: "O[C@@H]1[C@@H](O)[C@H](O)[C@H](O[C@H]2[C@H](O)[C@@H](O)[C@H](O)[C@H](CO)O2)[C@H](CO)O1",
    liabilities: ["reducing_sugar", "aldehyde_carbonyl"],
  },
  lactose_anh: {
    id: "lactose_anh",
    name: "Lactose Anhydrous",
    cat: "diluent",
    role: "Direct Compression Diluent",
    chem: "Beta-lactose / alpha-lactose blend with reactive reducing carbonyl group.",
    prop: "Suitable for moisture-sensitive APIs, but retains full Maillard reaction liability with amines.",
    formula: "C12H22O11",
    mw: 342.30,
    cas: "63-42-3",
    smiles: "O[C@@H]1[C@@H](O)[C@H](O)[C@H](O[C@H]2[C@H](O)[C@@H](O)[C@H](O)[C@H](CO)O2)[C@H](CO)O1",
    liabilities: ["reducing_sugar", "aldehyde_carbonyl"],
  },
  mcc: {
    id: "mcc",
    name: "Microcrystalline Cellulose (Avicel PH-101/102)",
    cat: "diluent",
    role: "Direct Compression Binder-Diluent",
    chem: "Purified, partially depolymerized cellulose (non-reducing glucose polymer).",
    prop: "Inert, non-reducing, excellent plastic deformation under compression. First-line substitute for lactose.",
    formula: "(C6H10O5)n",
    mw: 36000,
    cas: "9004-34-6",
    smiles: "OC[C@H]1O[C@@H](O[C@H]2[C@H](O)[C@@H](O)[C@@H](O[C@H]3[C@H](O)[C@@H](O)[C@@H](O)O[C@@H]3CO)O[C@@H]2CO)[C@H](O)[C@@H](O)[C@@H]1O",
    liabilities: ["non_reducing_inert"],
  },
  dcp: {
    id: "dcp",
    name: "Dicalcium Phosphate (DCP / Emcompress)",
    cat: "diluent",
    role: "Inorganic Diluent / Filler",
    chem: "Divalent calcium salt (CaHPO4 · 2H2O), alkaline microclimate (pH ≈ 7.0–7.5).",
    prop: "Insoluble, brittle fracture. Chelation liability with fluoroquinolones and tetracyclines; incompatible with acid-sensitive drugs.",
    formula: "CaHPO4 · 2H2O",
    mw: 172.09,
    cas: "7789-77-7",
    smiles: "[Ca+2].[O-]P(=O)(O)[O-]",
    liabilities: ["divalent_cation", "chelation_donor", "alkaline_microclimate"],
  },
  mannitol: {
    id: "mannitol",
    name: "Mannitol",
    cat: "diluent",
    role: "Non-Reducing Sugar Alcohol / Diluent",
    chem: "Hexahydric alcohol (polyol), completely devoid of reactive carbonyl groups.",
    prop: "Non-hygroscopic, cool mouthfeel. Ideal substitute for lactose with amine APIs; caution with freeze-dried proteins.",
    formula: "C6H14O6",
    mw: 182.17,
    cas: "69-65-8",
    smiles: "C([C@H]([C@H]([C@@H]([C@@H](CO)O)O)O)O)O",
    liabilities: ["non_reducing_polyol"],
  },
  sorbitol: {
    id: "sorbitol",
    name: "Sorbitol",
    cat: "diluent",
    role: "Polyol Diluent & Plasticizer",
    chem: "D-glucitol non-reducing hexitol sugar alcohol.",
    prop: "Non-reducing, sweet taste. Resistant to Maillard browning; hygroscopic at RH > 60%.",
    formula: "C6H14O6",
    mw: 182.17,
    cas: "50-70-4",
    smiles: "C([C@H]([C@@H]([C@@H]([C@H](CO)O)O)O)O)O",
    liabilities: ["non_reducing_polyol", "moisture_sorbent"],
  },
  dextrose: {
    id: "dextrose",
    name: "Dextrose / D-Glucose",
    cat: "diluent",
    role: "Soluble Monosaccharide Diluent",
    chem: "D-glucose open-chain aldohexose with terminal active aldehyde group.",
    prop: "Extremely reactive toward amine drugs; accelerates Maillard browning 5x faster than lactose.",
    formula: "C6H12O6",
    mw: 180.16,
    cas: "50-99-7",
    smiles: "O=C[C@@H](O)[C@H](O)[C@@H](O)[C@@H](O)CO",
    liabilities: ["reducing_sugar", "aldehyde_carbonyl"],
  },
  sucrose: {
    id: "sucrose",
    name: "Sucrose",
    cat: "diluent",
    role: "Sweetener & Dry Binder",
    chem: "Non-reducing disaccharide; inverts at pH < 4.0 into reducing glucose and fructose.",
    prop: "Inversion at low microenvironmental pH releases reactive reducing sugars capable of Maillard reaction.",
    formula: "C12H22O11",
    mw: 342.30,
    cas: "57-50-1",
    smiles: "O[C@H]1[C@H](O)[C@@H](CO)O[C@@]1(CO)O[C@@H]2[C@H](O)[C@@H](O)[C@H](O)[C@H](CO)O2",
    liabilities: ["inversion_reducing_sugar"],
  },
  pregel_starch: {
    id: "pregel_starch",
    name: "Pregelatinized Starch (Starch 1500)",
    cat: "diluent",
    role: "Multifunctional Binder-Diluent-Disintegrant",
    chem: "Mechanically rupture-processed corn starch with amylose and amylopectin.",
    prop: "Non-reducing, self-lubricating, acts as a moisture scavenger to protect hydrolyzable drugs.",
    formula: "(C6H10O5)n",
    mw: 50000,
    cas: "9005-25-8",
    smiles: "OC[C@H]1O[C@@H](O[C@H]2[C@H](O)[C@@H](O)[C@@H](O)O[C@@H]2CO)[C@H](O)[C@@H](O)[C@@H]1O",
    liabilities: ["non_reducing_inert", "moisture_scavenger"],
  },

  // --- Lubricants & Glidants ---
  mg_stearate: {
    id: "mg_stearate",
    name: "Magnesium Stearate",
    cat: "lubricant",
    role: "Boundary Hydrophobic Lubricant",
    chem: "Magnesium salt of stearic and palmitic acids; commercial grades contain basic MgO and Mg(OH)2 impurities.",
    prop: "High lubrication efficiency at 0.25–1.0%. Over-blending causes dissolution delay; alkaline surface accelerates ester hydrolysis.",
    formula: "Mg(C18H35O2)2",
    mw: 591.24,
    cas: "557-04-0",
    smiles: "[Mg+2].[O-]C(=O)CCCCCCCCCCCCCCCCC.[O-]C(=O)CCCCCCCCCCCCCCCCC",
    liabilities: ["alkaline_metal", "divalent_cation", "hydrophobic_film", "delamination"],
  },
  stearic_acid: {
    id: "stearic_acid",
    name: "Stearic Acid",
    cat: "lubricant",
    role: "Acidic Boundary Lubricant",
    chem: "Saturated fatty acid (C18H36O2), slightly acidic surface.",
    prop: "Alternative to magnesium stearate for alkaline-sensitive or ester APIs; slightly lower lubricating efficiency.",
    formula: "C18H36O2",
    mw: 284.48,
    cas: "57-11-4",
    smiles: "CCCCCCCCCCCCCCCCCC(=O)O",
    liabilities: ["acidic_surface"],
  },
  ssf: {
    id: "ssf",
    name: "Sodium Stearyl Fumarate (Pruv)",
    cat: "lubricant",
    role: "Hydrophilic Lubricant",
    chem: "Sodium salt of stearyl fumarate ester, neutral to mildly acidic pH.",
    prop: "Superior chemical compatibility with ester and amine APIs; less sensitive to over-blending than magnesium stearate.",
    formula: "C22H39NaO4",
    mw: 390.53,
    cas: "4070-80-8",
    smiles: "CCCCCCCCCCCCCCCCCOC(=O)/C=C/C(=O)[O-].[Na+]",
    liabilities: ["neutral_lubricant"],
  },
  talc: {
    id: "talc",
    name: "Talc (Purified Magnesium Silicate)",
    cat: "lubricant",
    role: "Glidant & Secondary Lubricant",
    chem: "Hydrated magnesium sheet silicate [Mg3Si4O10(OH)2].",
    prop: "Reduces die wall friction; basic lipophilic amine drugs can undergo surface adsorption onto exposed silanol sites.",
    formula: "Mg3Si4O10(OH)2",
    mw: 379.27,
    cas: "14807-96-6",
    smiles: "[Mg+2].[Mg+2].[Mg+2].[OH-].[OH-].[O-][Si](=O)O[Si](=O)[O-].[O-][Si](=O)O[Si](=O)[O-]",
    liabilities: ["silanol_adsorption", "cation_exchange"],
  },
  silicon_dioxide: {
    id: "silicon_dioxide",
    name: "Colloidal Silicon Dioxide (Aerosil 200)",
    cat: "lubricant",
    role: "Glidant & Moisture Scavenger",
    chem: "Submicroscopic fumed silica with active surface silanol groups (Si-OH).",
    prop: "Improves blend flow at 0.1–0.5%; high surface area may adsorb trace moisture and cationic amine APIs.",
    formula: "SiO2",
    mw: 60.08,
    cas: "7631-86-9",
    smiles: "O=[Si]=O",
    liabilities: ["silanol_adsorption", "high_surface_area"],
  },

  // --- Binders & Polymers ---
  pvp: {
    id: "pvp",
    name: "Povidone (PVP / Plasdone K-29/32)",
    cat: "binder",
    role: "Polymeric Wet & Dry Binder",
    chem: "1-ethenylpyrrolidin-2-one synthetic homopolymer. Commercial grades contain 100–400 ppm trace organic peroxides and formic acid.",
    prop: "Strong binding, rapid dissolution. Trace peroxides catalyze oxidative degradation of electron-rich double bonds, phenothiazines, and steroids.",
    formula: "(C6H9NO)n",
    mw: 40000,
    cas: "9003-39-8",
    smiles: "C1CCN(C1=O)C=C",
    liabilities: ["peroxide_impurities", "formic_acid"],
  },
  copovidone: {
    id: "copovidone",
    name: "Copovidone (Kollidon VA 64)",
    cat: "binder",
    role: "Vinylpyrrolidone-Vinyl Acetate Copolymer",
    chem: "Copolymer of N-vinylpyrrolidone and vinyl acetate (60:40 ratio).",
    prop: "Lower hygroscopicity and superior plastic deformation over PVP homopolymer. Significantly lower trace peroxide levels.",
    formula: "(C6H9NO)n · (C4H6O2)m",
    mw: 65000,
    cas: "25086-89-9",
    smiles: "C1CCN(C1=O)C=C.CC(=O)OC=C",
    liabilities: ["low_peroxide"],
  },
  hpmc: {
    id: "hpmc",
    name: "Hypromellose (HPMC / Methocel)",
    cat: "binder",
    role: "Non-Ionic Polymeric Binder / Matrix Former",
    chem: "Propylene glycol ether of methylcellulose; non-ionic cellulosic polymer.",
    prop: "Chemically inert, stable across pH 3.0–11.0. Resistant to oxidation and ionic incompatibilities; premier substitute for PVP.",
    formula: "(C8H15O8)n",
    mw: 86000,
    cas: "9004-65-3",
    smiles: "COCC1OC(OC)C(O)C(OC)C1O",
    liabilities: ["non_ionic_inert"],
  },

  // --- Disintegrants ---
  crospovidone: {
    id: "crospovidone",
    name: "Crospovidone (Polyplasdone XL)",
    cat: "disintegrant",
    role: "Crosslinked Superdisintegrant",
    chem: "Crosslinked homopolymer of N-vinyl-2-pyrrolidone; insoluble non-ionic network.",
    prop: "Rapid wicking without forming viscous gel. Disintegration rate is completely independent of stomach pH (unlike ionic SSG).",
    formula: "(C6H9NO)n",
    mw: 1000000,
    cas: "25249-54-1",
    smiles: "C1CCN(C1=O)C=C",
    liabilities: ["wicking_capillary", "ph_independent"],
  },
  ssg: {
    id: "ssg",
    name: "Sodium Starch Glycolate (Explotab)",
    cat: "disintegrant",
    role: "Ionic Superdisintegrant",
    chem: "Sodium salt of carboxymethyl ether of potato starch.",
    prop: "Massive swelling mechanism (up to 300-fold). In acidic microenvironments (pH < 3), carboxymethyl groups protonate, collapsing swelling and delaying disintegration.",
    formula: "(C8H11NaO7)n",
    mw: 500000,
    cas: "9063-38-1",
    smiles: "OCC1OC(OCC(=O)[O-].[Na+])C(O)C(O)C1O",
    liabilities: ["acid_protonation_collapse", "ionic_carboxymethyl"],
  },
  croscarmellose: {
    id: "croscarmellose",
    name: "Croscarmellose Sodium (Ac-Di-Sol)",
    cat: "disintegrant",
    role: "Crosslinked Cellulosic Disintegrant",
    chem: "Crosslinked sodium carboxymethylcellulose.",
    prop: "Combines wicking and rapid cross-swelling. Minor loss of swelling at very low gastric pH.",
    formula: "(C8H11NaO7)n",
    mw: 90000,
    cas: "74811-65-7",
    smiles: "OCC1OC(OCC(=O)[O-].[Na+])C(O)C(O)C1O",
    liabilities: ["ionic_carboxymethyl"],
  },

  // --- Surfactants & Solubilizers ---
  peg: {
    id: "peg",
    name: "Polyethylene Glycol (PEG 3350 / 6000)",
    cat: "surfactant",
    role: "Hydrophilic Binder, Solvent & Suppository Base",
    chem: "Condensation polymer of ethylene oxide with terminal reactive primary alcohol (-OH) groups.",
    prop: "Readily undergoes transesterification with ester APIs (aspirin, penicillin); hygroscopic moisture absorption.",
    formula: "H(OCH2CH2)nOH",
    mw: 4000,
    cas: "25322-68-3",
    smiles: "OCCOCCOCCO",
    liabilities: ["terminal_hydroxyl", "transesterification_donor", "peroxide_trace"],
  },
  polysorbate_80: {
    id: "polysorbate_80",
    name: "Polysorbate 80 (Tween 80)",
    cat: "surfactant",
    role: "Non-Ionic Surfactant & Solubilizer",
    chem: "Polyoxyethylene (20) sorbitan monooleate.",
    prop: "Solubilizes lipophilic APIs; autoxidizes on storage releasing reactive hydroperoxides; entrapment of parabens in micelles.",
    formula: "C64H124O26",
    mw: 1310,
    cas: "9005-65-6",
    smiles: "CCCCCCCC/C=C\\CCCCCCCC(=O)OCC(O)CO",
    liabilities: ["peroxide_impurities", "micellar_binding", "hydrolysis"],
  },
  sls: {
    id: "sls",
    name: "Sodium Lauryl Sulfate (SLS / SDS)",
    cat: "surfactant",
    role: "Anionic Wetting Agent & Dissolution Aid",
    chem: "Sodium dodecyl sulfate anionic organosulfate surfactant.",
    prop: "Enhances wettability of hydrophobic drugs. Incompatible with cationic preservatives and basic amine drugs (precipitation).",
    formula: "C12H25NaO4S",
    mw: 288.38,
    cas: "151-21-3",
    smiles: "CCCCCCCCCCCCOS(=O)(=O)[O-].[Na+]",
    liabilities: ["anionic_charge", "cationic_precipitant"],
  },

  // --- Buffers, Acidulants & Alkalizers ---
  citric_acid: {
    id: "citric_acid",
    name: "Citric Acid Anhydrous",
    cat: "buffer_acidulant",
    role: "Acidulant, Effervescent Component & Buffer",
    chem: "Tricarboxylic organic hydroxy acid [2-hydroxypropane-1,2,3-tricarboxylic acid].",
    prop: "Lowers microenvironmental pH; reacts with carbonates to evolve CO2; accelerates acid-catalyzed decomposition of benzimidazoles.",
    formula: "C6H8O7",
    mw: 192.12,
    cas: "77-92-9",
    smiles: "OC(=O)CC(O)(CC(=O)O)C(=O)O",
    liabilities: ["acidic_microclimate", "effervescence_partner"],
  },
  tartaric_acid: {
    id: "tartaric_acid",
    name: "Tartaric Acid",
    cat: "buffer_acidulant",
    role: "Acidulant & Effervescent Agent",
    chem: "Dicarboxylic dihydroxy acid; forms insoluble precipitates with calcium salts.",
    prop: "Acidifies formulation core; precipitates calcium tartrate with DCP or calcium carbonate.",
    formula: "C4H6O6",
    mw: 150.09,
    cas: "87-69-4",
    smiles: "O=C(O)C(O)C(O)C(=O)O",
    liabilities: ["acidic_microclimate", "calcium_precipitant"],
  },
  meglumine: {
    id: "meglumine",
    name: "Meglumine (N-Methylglucamine)",
    cat: "buffer_acidulant",
    role: "Organic Alkaline Stabilizer & Counterion",
    chem: "Amino sugar derived from sorbitol [1-deoxy-1-(methylamino)-D-glucitol].",
    prop: "Creates basic microenvironment (pH 9.5–10.5); vital stabilizer for acid-labile benzimidazoles (omeprazole, pantoprazole).",
    formula: "C7H17NO5",
    mw: 195.21,
    cas: "6284-40-8",
    smiles: "CNCC(O)C(O)C(O)C(O)CO",
    liabilities: ["alkaline_stabilizer", "secondary_amine"],
  },
  sodium_bicarbonate: {
    id: "sodium_bicarbonate",
    name: "Sodium Bicarbonate",
    cat: "buffer_acidulant",
    role: "Effervescent Base & Alkaline Buffer",
    chem: "Inorganic monosodium hydrogen carbonate salt (NaHCO3).",
    prop: "Rapidly reacts with acidic APIs and organic acids in moisture to evolve CO2 gas; stabilizes acid-labile drugs.",
    formula: "NaHCO3",
    mw: 84.01,
    cas: "144-55-8",
    smiles: "[Na+].[O-]C(=O)O",
    liabilities: ["carbonates", "co2_evolution", "alkaline_buffer"],
  },
  calcium_carbonate: {
    id: "calcium_carbonate",
    name: "Calcium Carbonate",
    cat: "buffer_acidulant",
    role: "Insoluble Alkaline Filler & Antacid",
    chem: "Inorganic divalent calcium carbonate salt (CaCO3).",
    prop: "Alkaline microclimate; divalent Ca2+ chelates tetracyclines and fluoroquinolones; effervesces with acids.",
    formula: "CaCO3",
    mw: 100.09,
    cas: "471-34-1",
    smiles: "[Ca+2].[O-]C(=O)[O-]",
    liabilities: ["divalent_cation", "carbonates", "alkaline_microclimate"],
  },

  // --- Antioxidants & Chelators ---
  ascorbic_acid: {
    id: "ascorbic_acid",
    name: "Ascorbic Acid (Vitamin C)",
    cat: "antioxidant_chelator",
    role: "Water-Soluble Reducing Antioxidant",
    chem: "Enediol lactone hexose derivative with strong reducing potential.",
    prop: "Sacrificial antioxidant; oxidizes to dehydroascorbic acid, protecting sensitive APIs; incompatible with ferric ions and alkali.",
    formula: "C6H8O6",
    mw: 176.12,
    cas: "50-81-7",
    smiles: "C(C(C1C(=C(C(=O)O1)O)O)O)O",
    liabilities: ["acidic_reducing_agent"],
  },
  bht: {
    id: "bht",
    name: "Butylated Hydroxytoluene (BHT)",
    cat: "antioxidant_chelator",
    role: "Lipophilic Free-Radical Scavenger",
    chem: "2,6-di-tert-butyl-4-methylphenol synthetic phenolic antioxidant.",
    prop: "Terminates free-radical chain auto-oxidation of lipid, double-bond, and steroid APIs at 0.01–0.1%.",
    formula: "C15H24O",
    mw: 220.35,
    cas: "128-37-0",
    smiles: "CC1=CC(=C(C(=C1)C(C)(C)C)O)C(C)(C)C",
    liabilities: ["phenolic_antioxidant"],
  },
  edta_na2: {
    id: "edta_na2",
    name: "Disodium Edetate (EDTA-Na2)",
    cat: "antioxidant_chelator",
    role: "Heavy Metal Chelating Synergist",
    chem: "Disodium ethylenediaminetetraacetate bidentate/hexadentate ligand.",
    prop: "Sequester trace Fe3+ and Cu2+ ions that catalyze oxidative degradation; synergistic with BHT and ascorbic acid.",
    formula: "C10H14N2Na2O8",
    mw: 336.21,
    cas: "139-33-3",
    smiles: "[Na+].[Na+].[O-]C(=O)CN(CCN(CC(=O)[O-])CC(=O)O)CC(=O)O",
    liabilities: ["chelator_scavenger"],
  },

  // --- Preservatives ---
  bac: {
    id: "bac",
    name: "Benzalkonium Chloride (BAC)",
    cat: "preservative",
    role: "Cationic Antimicrobial Preservative",
    chem: "Alkyldimethylbenzylammonium chloride mixture (cationic quaternary ammonium surfactant).",
    prop: "Inactivated by anionic polymers (CMC, carbomer, alginates, SLS) via ionic precipitation and coacervation.",
    formula: "C21H38ClN",
    mw: 340.0,
    cas: "63449-41-2",
    smiles: "CCCCCCCCCCCC[N+](C)(C)Cc1ccccc1.[Cl-]",
    liabilities: ["cationic_charge", "anionic_precipitant"],
  },
  methylparaben: {
    id: "methylparaben",
    name: "Methylparaben",
    cat: "preservative",
    role: "Antimicrobial Preservative",
    chem: "Methyl 4-hydroxybenzoate phenolic ester.",
    prop: "Partitioning into non-ionic surfactant micelles (Polysorbate 80) reduces free preservative concentration and antimicrobial efficacy.",
    formula: "C8H8O3",
    mw: 152.15,
    cas: "99-76-3",
    smiles: "COC(=O)c1ccc(O)cc1",
    liabilities: ["micellar_binding", "phenolic_ester"],
  },
};

export const API_PRESETS = {
  fluoxetine: {
    id: "fluoxetine",
    name: "Fluoxetine HCl",
    cls: "Secondary Aliphatic Amine",
    liabilities: ["amine"],
    desc: "Secondary aliphatic amine with strong propensity for nucleophilic addition to reducing carbohydrates.",
    formula: "C17H18F3NO",
    mw: 309.33,
    cid: 3386,
    smiles: "CNCCC(c1ccccc1)Oc2ccc(C(F)(F)F)cc2",
  },
  lisinopril: {
    id: "lisinopril",
    name: "Lisinopril",
    cls: "Primary Amine & Dicarboxylic Acid",
    liabilities: ["amine", "ester_hydrolysis"],
    desc: "Lysine-derived primary aliphatic amine; highly reactive toward reducing sugars and alkaline hydrolysis.",
    formula: "C21H31N3O5",
    mw: 405.49,
    cid: 5362119,
    smiles: "NCCCC[C@H](NC(=O)[C@@H]1CCCN1C(=O)[C@H](CCc2ccccc2)NC)C(=O)O",
  },
  sertraline: {
    id: "sertraline",
    name: "Sertraline HCl",
    cls: "Secondary Amine",
    liabilities: ["amine"],
    desc: "Secondary amine antidepressant susceptible to Maillard reaction and yellow/brown discoloration.",
    formula: "C17H17Cl2N",
    mw: 306.23,
    cid: 68617,
    smiles: "CNC1CCC(c2ccc(Cl)c(Cl)c2)c3ccccc13",
  },
  amlodipine: {
    id: "amlodipine",
    name: "Amlodipine Besylate",
    cls: "Primary Aliphatic Amine",
    liabilities: ["amine", "ester_hydrolysis"],
    desc: "Contains free primary aminoethoxy side chain; rapid degradation with lactose at 40°C/75% RH.",
    formula: "C20H25ClN2O5",
    mw: 408.88,
    cid: 2162,
    smiles: "CCOC(=O)C1=C(C)NC(COCCN)=C(C1c2ccccc2Cl)C(=O)OC",
  },
  aspirin: {
    id: "aspirin",
    name: "Aspirin (Acetylsalicylic Acid)",
    cls: "Ester & Carboxylic Acid",
    liabilities: ["ester_alkaline", "transesterification", "moisture"],
    desc: "Phenolic acetate ester; rapidly hydrolyzed by alkaline metallic lubricants and transesterified by PEGs.",
    formula: "C9H8O4",
    mw: 180.16,
    cid: 2244,
    smiles: "CC(=O)Oc1ccccc1C(=O)O",
  },
  ciprofloxacin: {
    id: "ciprofloxacin",
    name: "Ciprofloxacin HCl",
    cls: "Fluoroquinolone Chelator",
    liabilities: ["cation_chelation"],
    desc: "3-carboxyl and 4-keto oxygen functions form tight bidentate chelation complexes with polyvalent cations (Ca²⁺, Mg²⁺).",
    formula: "C17H18FN3O3",
    mw: 331.34,
    cid: 2764,
    smiles: "O=C(O)c1cn(C2CC2)c3cc(N4CCNCC4)c(F)cc3c1=O",
  },
  doxycycline: {
    id: "doxycycline",
    name: "Doxycycline / Tetracycline",
    cls: "Tetracycline Chelator",
    liabilities: ["cation_chelation"],
    desc: "Polycyclic naphthacene carboxamide with multiple coordination sites for polyvalent metal ions.",
    formula: "C22H24N2O8",
    mw: 444.43,
    cid: 54671203,
    smiles: "CC1c2cccc(O)c2C(=O)C3C(O)C4(O)C(=O)C(C(=N)O)=C(O)C4(N(C)C)CC13",
  },
  omeprazole: {
    id: "omeprazole",
    name: "Omeprazole",
    cls: "Substituted Benzimidazole",
    liabilities: ["acid_labile"],
    desc: "Pyridine-sulfinyl-benzimidazole; undergoes instantaneous acid-catalyzed decomposition into sulfenic acid.",
    formula: "C17H19N3O3S",
    mw: 345.42,
    cid: 4594,
    smiles: "COc1ccc2nc(S(=O)Cc3ncc(C)c(OC)c3C)[nH]c2c1",
  },
  pantoprazole: {
    id: "pantoprazole",
    name: "Pantoprazole Sodium",
    cls: "Acid-Labile Benzimidazole",
    liabilities: ["acid_labile"],
    desc: "Decomposes instantaneously in acidic microenvironments; requires basic buffering excipients (Meglumine, Sodium Bicarbonate).",
    formula: "C16H14F2N3NaO4S",
    mw: 405.35,
    cid: 23668828,
    smiles: "COc1ncc(CS(=O)c2nc3cc(OC(F)F)ccc3[n-]2)c(OC)c1.[Na+]",
  },
  prednisolone: {
    id: "prednisolone",
    name: "Prednisolone",
    cls: "Oxidizable Corticosteroid",
    liabilities: ["oxidation"],
    desc: "Steroid nucleus with dihydroxyacetone side chain susceptible to peroxide-mediated oxidative cleavage.",
    formula: "C21H28O5",
    mw: 360.44,
    cid: 5755,
    smiles: "OCC(=O)C1(O)CCC2C3CCC4=CC(=O)C=CC4(C)C3C(O)CC21C",
  },
  amitriptyline: {
    id: "amitriptyline",
    name: "Amitriptyline HCl",
    cls: "Tricyclic Basic Amine",
    liabilities: ["adsorption"],
    desc: "Lipophilic tertiary amine susceptible to surface adsorption and prolonged retention on silanol-rich glidants.",
    formula: "C20H23N",
    mw: 277.40,
    cid: 2160,
    smiles: "CN(C)CCC=C1c2ccccc2CCc3ccccc13",
  },
  cefaclor: {
    id: "cefaclor",
    name: "Cefaclor / Amoxicillin",
    cls: "Beta-Lactam Antibiotic",
    liabilities: ["beta_lactam", "amine"],
    desc: "Strained 4-membered beta-lactam ring sensitive to nucleophilic ring-opening by water and reactive excipient functional groups.",
    formula: "C15H14ClN3O4S",
    mw: 367.81,
    cid: 51039,
    smiles: "N[C@@H](C(=O)N[C@@H]1C(=O)N2C(Cl)=C(CS[C@H]12)C(=O)O)c3ccccc3",
  },
  gabapentin: {
    id: "gabapentin",
    name: "Gabapentin",
    cls: "Gamma-Aminobutyric Acid Analog (Primary Amine)",
    liabilities: ["amine"],
    desc: "Contains free primary amino group; undergoes rapid intramolecular cyclization to toxic gabapentin-lactam when formulated with reducing carbohydrates (Lactose).",
    formula: "C9H17NO2",
    mw: 171.24,
    cid: 3446,
    smiles: "NCC1(CC(=O)O)CCCCC1",
  },
  metformin: {
    id: "metformin",
    name: "Metformin HCl",
    cls: "Aliphatic Biguanide Basic Amine",
    liabilities: ["adsorption"],
    desc: "Strongly basic hydrophilic amine; high potential for surface adsorption onto acidic silicates and moisture uptake.",
    formula: "C4H11N5",
    mw: 129.16,
    cid: 4091,
    smiles: "CN(C)C(=N)NC(=N)N",
  },
  paracetamol: {
    id: "paracetamol",
    name: "Paracetamol (Acetaminophen)",
    cls: "Acylated Phenolic Amide",
    liabilities: ["oxidation"],
    desc: "Phenolic hydroxyl group is susceptible to trace peroxide oxidation and hydrolytic cleavage to 4-aminophenol.",
    formula: "C8H9NO2",
    mw: 151.16,
    cid: 1983,
    smiles: "CC(=O)Nc1ccc(O)cc1",
  },
  atorvastatin: {
    id: "atorvastatin",
    name: "Atorvastatin Calcium",
    cls: "Lipophilic Dihydroxy Acid",
    liabilities: ["acid_labile", "oxidation"],
    desc: "Hydroxy acid active form rapidly cyclizes into inactive lactone at pH < 6.0; sensitive to trace peroxides.",
    formula: "C33H35FN2O5",
    mw: 558.64,
    cid: 60823,
    smiles: "CC(C)c1c(C(=O)Nc2ccccc2)c(c3ccccc3)n(CCC(O)CC(O)CC(=O)O)c1c4ccc(F)cc4",
  },
  amoxicillin: {
    id: "amoxicillin",
    name: "Amoxicillin Trihydrate",
    cls: "Aminopenicillin (Beta-Lactam & Amine)",
    liabilities: ["beta_lactam", "amine", "moisture"],
    desc: "Dual liability: strained beta-lactam hydrolyzes with moisture, while free primary amine triggers Maillard browning with reducing sugars.",
    formula: "C16H19N3O5S",
    mw: 365.40,
    cid: 33613,
    smiles: "CC1(C)S[C@@H]2[C@H](NC(=O)[C@H](N)c3ccc(O)cc3)C(=O)N2[C@H]1C(=O)O",
  },
  ceftriaxone: {
    id: "ceftriaxone",
    name: "Ceftriaxone Sodium",
    cls: "Cephalosporin Chelator",
    liabilities: ["beta_lactam", "cation_chelation"],
    desc: "Beta-lactam core plus carboxyl groups that form insoluble crystalline chelates with calcium-containing diluents (DCP, CaCO3).",
    formula: "C18H18N8O7S3",
    mw: 554.58,
    cid: 5479530,
    smiles: "CON=C(C(=O)NC1C(=O)N2C(C(=O)O)=C(CSc3nc(=O)c(=O)[nH]n3C)CSC12)c4csc(N)n4",
  },
  levothyroxine: {
    id: "levothyroxine",
    name: "Levothyroxine Sodium (T4)",
    cls: "Deiodinated Amino Acid",
    liabilities: ["amine", "moisture", "oxidation"],
    desc: "Extremely unstable to moisture, light, and peroxides; amino acid primary amine undergoes Maillard reaction with lactose.",
    formula: "C15H11I4NO4",
    mw: 776.87,
    cid: 5819,
    smiles: "NC(Cc1cc(I)c(Oc2cc(I)c(O)c(I)c2)c(I)c1)C(=O)O",
  },
  epinephrine: {
    id: "epinephrine",
    name: "Epinephrine (Adrenaline)",
    cls: "Oxidizable Catecholamine",
    liabilities: ["oxidation"],
    desc: "Readily oxidized to adrenochrome and dark melanin pigments by trace organic peroxides present in povidone (PVP) excipients.",
    formula: "C9H13NO3",
    mw: 183.20,
    cid: 5816,
    smiles: "CNC[C@H](O)c1ccc(O)c(O)c1",
  },
  clopidogrel: {
    id: "clopidogrel",
    name: "Clopidogrel Bisulfate",
    cls: "Thienopyridine Methyl Ester",
    liabilities: ["ester_alkaline", "moisture"],
    desc: "Methyl ester moiety undergoes rapid base-catalyzed hydrolytic cleavage to inactive carboxylic acid in the presence of basic lubricants.",
    formula: "C16H16ClNO2S",
    mw: 321.82,
    cid: 60606,
    smiles: "COC(=O)[C@@H](c1ccccc1Cl)N2CCc3sccc3C2",
  },
  nitroglycerin: {
    id: "nitroglycerin",
    name: "Nitroglycerin",
    cls: "Volatile Nitrate Ester",
    liabilities: ["transesterification"],
    desc: "Readily undergoes transesterification with polyethylene glycol (PEG) excipients and continuous vapor phase volatilization.",
    formula: "C3H5N3O9",
    mw: 227.09,
    cid: 4510,
    smiles: "C(C(CO[N+](=O)[O-])O[N+](=O)[O-])O[N+](=O)[O-]",
  },
  tacrolimus: {
    id: "tacrolimus",
    name: "Tacrolimus",
    cls: "Macrolide Lactone",
    liabilities: ["oxidation", "ester_alkaline"],
    desc: "Sensitive to trace organic peroxides in povidone binders and alkaline hydrolysis by basic metallic stearates.",
    formula: "C44H69NO12",
    mw: 804.02,
    cid: 445643,
    smiles: "CC1CC(=O)C(CC=C)NC(=O)C(=O)C2(O)CCCCN2C(=O)C(O)C(C)C1",
  },
  warfarin: {
    id: "warfarin",
    name: "Warfarin Sodium",
    cls: "4-Hydroxycoumarin",
    liabilities: ["oxidation", "adsorption"],
    desc: "Enolic 4-hydroxycoumarin core adsorbs onto talc and basic silicate glidants; sensitive to oxidizing impurities.",
    formula: "C19H16O4",
    mw: 308.33,
    cid: 54678486,
    smiles: "CC(=O)CC(c1ccccc1)c2c(O)c3ccccc3oc2=O",
  },
  ibuprofen: {
    id: "ibuprofen",
    name: "Ibuprofen",
    cls: "Propionic Acid NSAID",
    liabilities: ["transesterification"],
    desc: "Low-melting carboxylic acid API; forms low-melting eutectic mixtures and undergoes esterification with polyols.",
    formula: "C13H18O2",
    mw: 206.28,
    cid: 3672,
    smiles: "CC(C)Cc1ccc(cc1)C(C)C(=O)O",
  },
};

export const INCOMPATIBILITY_RULES = [
  {
    id: "maillard",
    match: (api, exc) =>
      api.liabilities.includes("amine") &&
      (exc.id === "lactose_mono" ||
        exc.id === "lactose_anh" ||
        exc.id === "dextrose" ||
        exc.liabilities?.includes("reducing_sugar")),
    severity: "incompatible",
    title: "Maillard Condensation Reaction",
    mechanism:
      "The nucleophilic primary or secondary amine group of the drug attacks the electrophilic hemiacetal formyl carbon of the reducing carbohydrate in its open-chain aldehyde conformation. This produces an unstable N-glycosylamine, which undergoes Amadori rearrangement followed by 1,2-enolization and dehydration to form 5-hydroxymethylfurfural (5-HMF) and complex brown melanoidin polymers.",
    reactionScheme: "R-NH2 + R'-CH=O → R'-CH=N-R (Schiff Base) → Amadori Rearrangement → 5-HMF + Melanoidin Browning",
    degradants:
      "N-glycosylamine conjugates, 5-hydroxymethylfurfural (5-HMF), brown melanoidins, loss of API potency (10–30% within 3 months).",
    mitigation:
      "Strictly avoid reducing sugars. Substitute Lactose with non-reducing polyols (Mannitol, Sorbitol), Microcrystalline Cellulose (Avicel PH-102), or Pregelatinized Starch.",
  },
  {
    id: "ester_hydrolysis_mgstearate",
    match: (api, exc) =>
      api.liabilities.includes("ester_alkaline") &&
      (exc.id === "mg_stearate" || exc.liabilities?.includes("alkaline_metal")),
    severity: "incompatible",
    title: "Alkaline Ester Hydrolysis & Metal Ion Catalysis",
    mechanism:
      "Magnesium stearate contains trace alkaline impurities (MgO, Mg(OH)2) that establish a localized basic microenvironmental pH (pH > 9.0) in the presence of adsorbed moisture. This catalyzes base-mediated nucleophilic acyl substitution on the ester carbonyl of the API, liberating free salicylic acid and acetic acid.",
    reactionScheme: "R-COOR' + OH- (MgO/Mg(OH)2 catalyst) → R-COO- + R'-OH (Hydrolytic Cleavage)",
    degradants:
      "Salicylic acid, acetic acid (vinegar odor), magnesium salicylate salts; accelerated degradation with higher humidity.",
    mitigation:
      "Replace Magnesium Stearate with acidic or neutral lubricants such as Stearic Acid, Sodium Stearyl Fumarate (Pruv), or Hydrogenated Castor Oil (Lubritab).",
  },
  {
    id: "cation_chelation_dcp",
    match: (api, exc) =>
      api.liabilities.includes("cation_chelation") &&
      (exc.id === "dcp" ||
        exc.id === "mg_stearate" ||
        exc.id === "calcium_carbonate" ||
        exc.liabilities?.includes("divalent_cation")),
    severity: "incompatible",
    title: "Divalent Metal Ion Chelation & Inactivation",
    mechanism:
      "Divalent Ca²⁺ (from Dicalcium Phosphate / CaCO3) and Mg²⁺ coordinate with the bidentate 3-carboxyl and 4-keto oxygen atoms of fluoroquinolones and the 11,12-beta-dicarbonyl system of tetracyclines. This forms highly insoluble, bulky neutral coordination complexes that exhibit negligible aqueous solubility and severely blunted gastrointestinal absorption.",
    reactionScheme: "Ca²⁺ / Mg²⁺ + 2 [Drug Molecule (API)]⁻ → [Metal–Drug Complex]⁰ Insoluble Chelate Precipitation ↓",
    degradants:
      "Insoluble [Ca²⁺(Drug)2] and [Mg²⁺(Drug)] neutral chelates; up to 85% collapse in oral bioavailability.",
    mitigation:
      "Do not use Dicalcium Phosphate or calcium-containing excipients. Use non-ionic diluents like Microcrystalline Cellulose (Avicel / MCC PH-102) or Mannitol, and lubricate with Sodium Stearyl Fumarate.",
  },
  {
    id: "peroxide_oxidation_pvp",
    match: (api, exc) =>
      api.liabilities.includes("oxidation") &&
      (exc.id === "pvp" ||
        exc.id === "peg" ||
        exc.id === "polysorbate_80" ||
        exc.liabilities?.includes("peroxide_impurities")),
    severity: "incompatible",
    title: "Peroxide-Mediated Free-Radical Oxidation",
    mechanism:
      "Commercial Povidone (PVP), PEG, and Polysorbates contain residual organic hydroperoxides (ROOH) and formic acid formed during synthesis or autoxidation. These peroxides initiate homolytic free-radical cleavage of oxidizable double bonds, tertiary carbons, and the dihydroxyacetone side chain of corticosteroids and catecholamines.",
    reactionScheme: "Peroxide Homolysis (ROOH → RO• + •OH) | [Drug (API)]-H + •OH → [Drug]• (Oxidative Degradants)",
    degradants:
      "21-aldehyde and 17-ketosteroids, adrenochrome pigments, yellow/orange discoloration, loss of anti-inflammatory efficacy.",
    mitigation:
      "Switch to peroxide-free polymers like Hypromellose (HPMC), Copovidone, or specify low-peroxide PVP (< 50 ppm). Incorporate an antioxidant such as Butylated Hydroxytoluene (BHT 0.05%) or Alpha-Tocopherol.",
  },
  {
    id: "transesterification_peg",
    match: (api, exc) =>
      api.liabilities.includes("transesterification") &&
      (exc.id === "peg" || exc.liabilities?.includes("terminal_hydroxyl")),
    severity: "incompatible",
    title: "Transesterification Alcoholysis",
    mechanism:
      "The terminal primary hydroxyl groups of Polyethylene Glycol act as nucleophilic alcohols, attacking the ester linkage of the API in a transesterification reaction to yield PEG-acetylsalicylate and salicylic acid.",
    reactionScheme: "R-COOR' + H(OCH2CH2)nOH → R-COO-(CH2CH2O)n-H + R'-OH (Alcoholysis)",
    degradants:
      "PEG-ester conjugates, free salicylic acid, physical softening and loss of tablet hardness.",
    mitigation:
      "Avoid PEG as a binder or suppository base for ester-containing drugs. Use non-hydroxyl polymers (HPMC) or fatty glyceride bases (Witepsol, Suppocire).",
  },
  {
    id: "acid_disintegration_ssg",
    match: (api, exc) =>
      api.liabilities.includes("acid_labile") &&
      (exc.id === "ssg" || exc.liabilities?.includes("acid_protonation_collapse")),
    severity: "caution",
    title: "Acid Microenvironment Disintegration Collapse",
    mechanism:
      "Sodium starch glycolate relies on ionization of its carboxymethyl groups (-COO⁻ Na⁺) to generate mutual electrostatic repulsion and rapid water uptake. In acidic microenvironments or formulations without buffering, protonation to -COOH collapses hydrogel swelling and severely retards tablet disintegration.",
    reactionScheme: "-COO- Na+ + H+ → -COOH (Protonation collapses osmotic swelling matrix)",
    degradants:
      "Disintegration time extension from < 2 minutes to > 30 minutes; delayed gastric dissolution and erratic absorption.",
    mitigation:
      "Use non-ionic Crospovidone (Polyplasdone XL), whose crosslinked capillary wicking action is completely independent of pH.",
  },
  {
    id: "silanol_adsorption_talc",
    match: (api, exc) =>
      api.liabilities.includes("adsorption") &&
      (exc.id === "talc" ||
        exc.id === "silicon_dioxide" ||
        exc.liabilities?.includes("silanol_adsorption")),
    severity: "caution",
    title: "Silanol Surface Adsorption & Retarded Release",
    mechanism:
      "Surface silanol groups (Si-OH) on Talc and Colloidal Silicon Dioxide act as cation-exchange sites that electrostatically bind positively charged basic lipophilic amine drugs. This immobilizes a fraction of the drug substance on the insoluble silicate matrix.",
    reactionScheme: "Si-OH + [R-NH3]+ → Si-O-...[H3N-R]+ (Electrostatic Surface Immobilization)",
    degradants:
      "Incomplete drug release in dissolution testing (5–15% lower recovery); batch-to-batch dissolution variability.",
    mitigation:
      "Minimize Colloidal Silicon Dioxide to < 0.25% w/w, or replace Talc with Magnesium Stearate / SSF.",
  },
  {
    id: "acid_lability_omeprazole",
    match: (api, exc) =>
      api.liabilities.includes("acid_labile") &&
      (exc.id === "citric_acid" ||
        exc.id === "tartaric_acid" ||
        exc.id === "stearic_acid" ||
        exc.liabilities?.includes("acidic_microclimate")),
    severity: "incompatible",
    title: "Acid Microclimate Hydrolytic Degradation",
    mechanism:
      "Acid-labile benzimidazoles (omeprazole, pantoprazole) degrade instantaneously below pH 6.0 via pyridinium salt rearrangement into colored sulfenamides and polymerized tars.",
    reactionScheme: "Benzimidazole + H+ → Pyridinium cation → Sulfenamide → Polymerized Inactive Tar",
    degradants:
      "Sulfenic acid, sulfenamide adducts, dark purple/brown degradation products, total loss of antisecretory activity.",
    mitigation:
      "Formulate exclusively with alkaline core excipients (Meglumine, Sodium Bicarbonate, Calcium Carbonate) and apply enteric protection.",
  },
  {
    id: "effervescence_carbonates",
    match: (api, exc) =>
      (api.id === "citric_acid" || api.liabilities?.includes("acidic_surface")) &&
      (exc.id === "sodium_bicarbonate" || exc.id === "calcium_carbonate"),
    severity: "caution",
    title: "Moisture-Mediated Carbonate Effervescence",
    mechanism:
      "Organic carboxylic acids in the presence of trace moisture react with bicarbonate or carbonate salts to produce carbonic acid, which spontaneously liberates carbon dioxide gas.",
    reactionScheme: "H+ + HCO3- → H2CO3 → H2O + CO2 ↑ (Moisture Gas Liberation)",
    degradants:
      "Premature tablet blistering, canister pressurization, loss of tablet mechanical hardness.",
    mitigation:
      "Maintain manufacturing humidity < 25% RH; utilize desiccant molecular sieves in packaging; dry granulate components separately.",
  },
  {
    id: "cationic_anionic_precipitation",
    match: (api, exc) =>
      (api.liabilities?.includes("cationic") && exc.liabilities?.includes("anionic_charge")) ||
      (exc.id === "bac" && (api.liabilities?.includes("anionic_charge") || exc.id === "sls")),
    severity: "incompatible",
    title: "Ionic Coacervation & Precipitation",
    mechanism:
      "Positively charged quaternary ammonium surfactants electrostatically pair with negatively charged sulfates or carboxylates, precipitating an insoluble water-insoluble neutral complex.",
    reactionScheme: "[R4N]+ + [R'-SO4]- → [R4N+ · -O4SR'] (Insoluble Complex Precipitation ↓)",
    degradants:
      "Turbid coacervate droplets, loss of antimicrobial preservative efficacy, complete precipitation.",
    mitigation:
      "Use non-ionic preservatives (Methylparaben, Phenoxyethanol) or non-ionic surfactants (Polysorbate 80).",
  },
  {
    id: "surfactant_micellar_binding",
    match: (api, exc) =>
      (api.id === "methylparaben" || api.liabilities?.includes("micellar_binding")) &&
      exc.id === "polysorbate_80",
    severity: "caution",
    title: "Surfactant Micellar Sequestration",
    mechanism:
      "Non-ionic surfactant micelles partition phenolic preservatives into their hydrophobic core, depleting the unassociated free preservative concentration in the aqueous phase below the minimum inhibitory concentration (MIC).",
    reactionScheme: "Preservative(free) + Micelle ⇌ Preservative(micellar entrapped) [Free Antimicrobial Depletion]",
    degradants:
      "Failure of USP <51> Antimicrobial Effectiveness Testing (AET); microbial proliferation.",
    mitigation:
      "Increase preservative concentration proportionally, or substitute with parabens with different partition coefficients, or use Benzyl Alcohol.",
  },
  {
    id: "overblending_mgstearate",
    match: (api, exc) => exc.id === "mg_stearate",
    severity: "caution",
    title: "Hydrophobic Over-Lubrication & Dissolution Retardation",
    mechanism:
      "Magnesium stearate has a lamellar sheet-like crystal structure that delaminates during shear blending. Excessive blending time (> 5 minutes) coats drug and diluent granules with an uninterrupted hydrophobic film, delaying wetting, prolonging disintegration, and weakening interparticle bonding (capping).",
    reactionScheme: "Shear Delamination → Continuous 5-10 nm Hydrophobic Magnesium Stearate Film Coating",
    degradants:
      "Delayed dissolution rate, reduced tablet tensile strength, increased friability.",
    mitigation:
      "Limit Magnesium Stearate to 0.5–1.0% w/w; restrict final lubrication blending to 2–3 minutes at low shear (10–15 rpm).",
  },
];

export function checkCompatibility(apiObj, excObj) {
  for (const rule of INCOMPATIBILITY_RULES) {
    if (rule.match(apiObj, excObj)) {
      return {
        status: rule.severity,
        title: rule.title,
        mechanism: rule.mechanism,
        reactionScheme: rule.reactionScheme || "Direct chemical or physical interaction.",
        degradants: rule.degradants,
        mitigation: rule.mitigation,
      };
    }
  }
  return {
    status: "compatible",
    title: "Chemically & Physically Compatible",
    mechanism: `No known functional group conflict detected between ${apiObj.name} and ${excObj.name}. Normal formulation stability is anticipated under standard USP storage conditions.`,
    reactionScheme: "No deleterious reaction path detected under standard ambient humidity and room temperature.",
    degradants: "None expected.",
    mitigation: "Formulate according to standard Good Manufacturing Practice (GMP).",
  };
}

export function renderExcipientTool(root) {
  let selectedApiId = "fluoxetine";
  let selectedExcId = "lactose_mono";
  let activeTab = "pair"; // "pair" | "matrix" | "blend"
  let excCategoryFilter = "all";
  let apiSearchTerm = "";
  let excSearchTerm = "";

  let formulationExcs = new Set(["lactose_mono", "pvp", "croscarmellose", "mg_stearate"]);

  const render = () => {
    const apiObj = API_PRESETS[selectedApiId] || API_PRESETS.fluoxetine;
    const excObj = EXCIPIENTS_DATA[selectedExcId] || EXCIPIENTS_DATA.lactose_mono;
    const result = checkCompatibility(apiObj, excObj);

    root.innerHTML = `
      <div style="background:#080e1a;border:1px solid #1e293b;padding:12px;margin-bottom:14px;border-radius:2px">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
          <div>
            <h2 style="font-size:15px;color:#38bdf8;margin:0 0 3px 0;display:flex;align-items:center;gap:6px">
              <span>🧪</span> Drug–Excipient Incompatibility &amp; Stability Matrix
            </h2>
            <div style="font-size:11px;color:#94a3b8">
              Screen APIs against 35+ excipients for Maillard condensation, alkaline hydrolysis, cation chelation, peroxide oxidation, and formulation blend risks.
            </div>
          </div>
          <div style="display:flex;gap:4px">
            <button type="button" class="btn sm ${activeTab === "pair" ? "primary" : ""}" id="excTabPair" style="font-size:10.5px">🔬 1-on-1 Pair Inspector</button>
            <button type="button" class="btn sm ${activeTab === "matrix" ? "primary" : ""}" id="excTabMatrix" style="font-size:10.5px">📊 Full Compatibility Matrix</button>
            <button type="button" class="btn sm ${activeTab === "blend" ? "primary" : ""}" id="excTabBlend" style="font-size:10.5px">📦 Blend Formulation Screener</button>
          </div>
        </div>
      </div>

      <div id="excContent">
        ${renderStructureUploadBar("excApiStruct", { label: "Ingest Drug Molecule (.mol/.sdf/SMILES)", libraryTabLabel: "API Presets" })}
        ${renderStructureUploadBar("excExcipientStruct", { label: "Ingest Excipient Adjuvant (.mol/.sdf/SMILES)", libraryTabLabel: "Excipient Presets" })}
        <canvas id="excCanvas" class="chart" style="width:100%;height:180px;display:block;margin-top:8px"></canvas>
      </div>
      
      <!-- 🎓 Professor's Clinical & Academic Pearls -->
      <div class="panel" style="border-left:4px solid #38bdf8;background:rgba(56,189,248,0.03);margin-top:14px">
        <div class="panel-head">
          <h2 style="color:#38bdf8;display:flex;align-items:center;gap:6px">
            <span>🎓</span> Professor's Clinical &amp; Academic Pearls: Drug–Excipient Compatibility
          </h2>
          <span class="hint">USP &lt;1059&gt; · Ph.Eur. 5.15 · Handbook of Excipients</span>
        </div>
        <div style="font-size:11.5px;line-height:1.6;color:#cbd5e1;display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div>
            <strong style="color:#f8fafc">1. The Maillard Reaction in Solid Dosage Forms:</strong>
            <p style="margin:4px 0 8px 0;color:#94a3b8">
              Reducing sugars (lactose monohydrate/anhydrous, dextrose) undergo mutarotation to yield open-chain aldehydes that attack primary and secondary aliphatic amines (e.g. fluoxetine, sertraline, baclofen, lisinopril). This yields a Schiff base followed by irreversible Amadori rearrangement into 1-amino-1-deoxy-2-ketoses, causing dark brown tablet speckling and loss of potency. Substitute with microcrystalline cellulose (Avicel) or mannitol.
            </p>
            <strong style="color:#f8fafc">2. Magnesium Stearate Over-Lubrication &amp; Hydrolysis:</strong>
            <p style="margin:4px 0 0 0;color:#94a3b8">
              Magnesium stearate contains trace alkaline oxides (MgO/Mg(OH)2) that catalyze the alkaline hydrolysis of ester drugs (aspirin &rarr; salicylic acid, acetylsalicylic anhydride). Furthermore, excessive blending (&gt; 5 min) coats powder particles with a hydrophobic stearate film, increasing tablet dissolution time by up to 300%.
            </p>
          </div>
          <div>
            <strong style="color:#f8fafc">3. Peroxide Oxidation in Polymeric Excipients:</strong>
            <p style="margin:4px 0 8px 0;color:#94a3b8">
              Povidone (PVP), crospovidone, and polysorbates (Tween 80) contain residual trace organic hydroperoxides (&gt; 100 ppm) from industrial synthesis. These peroxides rapidly oxidize thioethers (e.g. methionines in peptides, phenothiazines), requiring addition of butylated hydroxytoluene (BHT) or EDTA.
            </p>
            <strong style="color:#f8fafc">4. Solid-State Divalent Cation Chelation:</strong>
            <p style="margin:4px 0 0 0;color:#fca5a5">
              ⚠️ Tetracyclines and fluoroquinolones (ciprofloxacin) form insoluble 4-point coordination chelates with divalent/trivalent cations (Ca²⁺ in dibasic calcium phosphate, Mg²⁺ in magnesium stearate), rendering the antibiotic unabsorbable in the GI tract.
            </p>
          </div>
        </div>
      </div>

    `;

    root.querySelector("#excTabPair")?.addEventListener("click", () => { activeTab = "pair"; render(); });
    root.querySelector("#excTabMatrix")?.addEventListener("click", () => { activeTab = "matrix"; render(); });
    root.querySelector("#excTabBlend")?.addEventListener("click", () => { activeTab = "blend"; render(); });

    const contentEl = root.querySelector("#excContent");
    if (activeTab === "pair") renderPairView(contentEl);
    else if (activeTab === "matrix") renderMatrixView(contentEl);
    else if (activeTab === "blend") renderBlendView(contentEl);
  };

  
  const drawExcRadar = (canvas, exc, api, status) => {
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const w = rect.width || 340;
    const h = 200;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h / 2 + 5;
    const r = Math.min(cx - 50, cy - 25);
    const axes = [
      { label: "Chem Stability", score: status === "incompatible" ? 25 : status === "caution" ? 55 : 95 },
      { label: "Moisture Resist", score: exc.liabilities && exc.liabilities.includes("hygroscopic") ? 35 : 85 },
      { label: "Compactibility", score: exc.cat === "diluent" ? 90 : exc.cat === "binder" ? 85 : 60 },
      { label: "Lubricity", score: exc.cat === "lubricant" ? 95 : 45 },
      { label: "Disintegration", score: exc.cat === "disintegrant" ? 95 : 70 },
    ];
    const n = axes.length;

    // Draw concentric polygons
    [0.25, 0.5, 0.75, 1.0].forEach(level => {
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
        const x = cx + Math.cos(angle) * r * level;
        const y = cy + Math.sin(angle) * r * level;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = "rgba(148, 163, 184, 0.15)";
      ctx.lineWidth = 1;
      ctx.stroke();
    });

    // Draw axes & labels
    for (let i = 0; i < n; i++) {
      const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
      const ax = cx + Math.cos(angle) * r;
      const ay = cy + Math.sin(angle) * r;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(ax, ay);
      ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
      ctx.stroke();

      const lx = cx + Math.cos(angle) * (r + 16);
      const ly = cy + Math.sin(angle) * (r + 14);
      ctx.fillStyle = "#94a3b8";
      ctx.font = "9px sans-serif";
      ctx.textAlign = Math.abs(Math.cos(angle)) < 0.1 ? "center" : Math.cos(angle) > 0 ? "left" : "right";
      ctx.fillText(axes[i].label, lx, ly);
    }

    // Draw data polygon
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
      const valR = (axes[i].score / 100) * r;
      const px = cx + Math.cos(angle) * valR;
      const py = cy + Math.sin(angle) * valR;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const isGood = status === "compatible";
    const isWarn = status === "caution";
    ctx.fillStyle = isGood ? "rgba(52, 211, 153, 0.25)" : isWarn ? "rgba(251, 191, 36, 0.25)" : "rgba(251, 113, 133, 0.3)";
    ctx.fill();
    ctx.strokeStyle = isGood ? "#34d399" : isWarn ? "#fbbf24" : "#fb7185";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Draw vertex dots
    for (let i = 0; i < n; i++) {
      const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
      const valR = (axes[i].score / 100) * r;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(angle) * valR, cy + Math.sin(angle) * valR, 3, 0, Math.PI * 2);
      ctx.fillStyle = "#fff";
      ctx.fill();
    }
  };

  let apiUploadStatusHtml = "";
  let excUploadStatusHtml = "";

  const renderPairView = (container) => {
    const apiObj = API_PRESETS[selectedApiId] || API_PRESETS.fluoxetine;
    const excObj = EXCIPIENTS_DATA[selectedExcId] || EXCIPIENTS_DATA.lactose_mono;
    const result = checkCompatibility(apiObj, excObj);

    const statusBadge =
      result.status === "incompatible"
        ? `<span class="chip rose" style="font-size:11px;font-weight:700">🚨 INCOMPATIBLE (Severe Degradation)</span>`
        : result.status === "caution"
        ? `<span class="chip amber" style="font-size:11px;font-weight:700">⚠️ CAUTION (Formulation Risk)</span>`
        : `<span class="chip cyan" style="font-size:11px;font-weight:700">✅ COMPATIBLE</span>`;

    // Filter excipients by category and search
    const filteredExcs = Object.entries(EXCIPIENTS_DATA).filter(([, e]) => {
      const matchCat = excCategoryFilter === "all" || e.cat === excCategoryFilter;
      const matchSearch = !excSearchTerm || e.name.toLowerCase().includes(excSearchTerm.toLowerCase()) || e.role.toLowerCase().includes(excSearchTerm.toLowerCase());
      return matchCat && matchSearch;
    });

    // Filter APIs by search
    const filteredApis = Object.entries(API_PRESETS).filter(([, a]) => {
      return !apiSearchTerm || a.name.toLowerCase().includes(apiSearchTerm.toLowerCase()) || a.cls.toLowerCase().includes(apiSearchTerm.toLowerCase());
    });

    container.innerHTML = `
      <div class="layout-2 wide-left">
        <div class="stack">
          <!-- Selector 1: API Substance -->
          <div class="panel">
            <div class="panel-head">
              <h2>1. Active Medicinal Drug (API)</h2>
              <span class="hint">${Object.keys(API_PRESETS).length} drugs available</span>
            </div>
            <div style="font-size:10px;color:#38bdf8;background:rgba(56,189,248,0.07);border:1px solid rgba(56,189,248,0.22);padding:5px 8px;border-radius:2px;margin-bottom:8px;line-height:1.4">
              💡 <strong>Terminology Note:</strong> In pharmacy &amp; medicine, <strong>API</strong> stands for <strong>Active Pharmaceutical Ingredient</strong> (the therapeutic drug itself, e.g. Aspirin or Metformin), distinct from inactive excipients (fillers, binders, lubricants).
            </div>
            <div style="margin-bottom:6px">
              <input type="text" id="excApiSearch" placeholder="🔍 Search active medication by name or class (e.g. aspirin, omeprazole, amine)..." value="${esc(apiSearchTerm)}" style="width:100%;font-size:11px;padding:5px 8px;background:#0d1522;border:1px solid #22314a;color:#fff" />
            </div>
            ${selectField("excApiSelect", "Select Active Drug Substance (API)", filteredApis.map(([k, v]) => ({ value: k, label: `${v.name} (${v.cls})` })), { value: selectedApiId })}
            ${renderStructureUploadBar("excApiStruct", { label: "Ingest Drug Structure (.mol/.sdf/SMILES)", libraryTabLabel: "API Presets" })}
            
            <!-- API 2D Structure Card -->
            <div style="margin-top:8px;padding:8px;background:#0d1522;border:1px solid #1e293b;font-size:11px;line-height:1.45;display:flex;gap:10px;align-items:center">
              <div style="flex:1">
                <div style="font-weight:700;color:#38bdf8">${esc(apiObj.name)}</div>
                <div style="color:#94a3b8;margin-top:2px"><strong>Chemical Class:</strong> ${esc(apiObj.cls)}</div>
                <div style="display:flex;gap:8px;font-size:10px;color:#94a3b8;margin-top:3px;flex-wrap:wrap">
                  ${apiObj.formula ? `<span>Formula: <strong style="color:#e2e8f0">${esc(apiObj.formula)}</strong></span>` : ""}
                  ${apiObj.mw ? `<span>MW: <strong style="color:#38bdf8">${fmt(apiObj.mw, 1)} g/mol</strong></span>` : ""}
                  ${apiObj.cid ? `<span>PubChem: <strong style="color:#a78bfa">#${apiObj.cid}</strong></span>` : ""}
                </div>
                ${apiObj.smiles ? `
                  <div style="margin-top:4px;background:#050912;padding:3px 5px;border-radius:2px;border:1px solid #151f30;overflow-x:auto">
                    <span style="font-size:8px;color:#64748b;font-weight:600;display:block">CANONICAL SMILES</span>
                    <code style="font-size:9.5px;color:#34d399;font-family:monospace;word-break:break-all">${esc(apiObj.smiles)}</code>
                  </div>
                ` : ""}
                <div style="color:#cbd5e1;margin-top:4px">${esc(apiObj.desc)}</div>
                <div style="margin-top:4px">
                  <span style="font-size:9px;color:#f43f5e;font-weight:700">REACTIVE LIABILITIES: </span>
                  <span class="chip rose" style="font-size:8.5px;padding:1px 5px">${(apiObj.liabilities || []).join(", ")}</span>
                </div>
              </div>
              <div style="width:95px;height:85px;background:#050a14;border:1px solid #1a2538;border-radius:2px;display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0">
                ${renderVisualStructureSvg(apiObj)}
              </div>
            </div>
          </div>

          <!-- Selector 2: Pharmaceutical Excipient -->
          <div class="panel">
            <div class="panel-head">
              <h2>2. Pharmaceutical Excipient</h2>
              <span class="hint">${filteredExcs.length} shown</span>
            </div>
            <!-- Category Tabs -->
            <div class="tag-row" style="margin-bottom:6px;gap:3px;flex-wrap:wrap">
              ${EXCIPIENT_CATEGORIES.map((c) => `
                <button type="button" class="btn sm ${excCategoryFilter === c.id ? "primary" : ""}" data-exccat="${c.id}" style="font-size:9.5px;padding:2px 6px">
                  ${c.label}
                </button>
              `).join("")}
            </div>
            <div style="margin-bottom:6px">
              <input type="text" id="excSearch" placeholder="🔍 Search excipients (e.g. lactose, stearate, pvp, cellulose)..." value="${esc(excSearchTerm)}" style="width:100%;font-size:11px;padding:5px 8px;background:#0d1522;border:1px solid #22314a;color:#fff" />
            </div>
            ${selectField("excSelect", "Select Excipient", filteredExcs.map(([k, v]) => ({ value: k, label: `${v.name} · ${v.role}` })), { value: selectedExcId })}
            ${renderStructureUploadBar("excExcipientStruct", { label: "Ingest Excipient Structure (.mol/.sdf/SMILES)", libraryTabLabel: "Excipient Presets" })}
            
            <!-- Excipient 2D Structure Card -->
            <div style="margin-top:8px;padding:8px;background:#0d1522;border:1px solid #1e293b;font-size:11px;line-height:1.45;display:flex;gap:10px;align-items:center">
              <div style="flex:1">
                <div style="display:flex;justify-content:space-between;align-items:center">
                  <span style="font-weight:700;color:#38bdf8">${esc(excObj.name)}</span>
                  <span class="chip gray" style="font-size:9.5px">${esc(excObj.role)}</span>
                </div>
                <div style="display:flex;gap:8px;font-size:10px;color:#94a3b8;margin-top:3px;flex-wrap:wrap">
                  ${excObj.formula ? `<span>Formula: <strong style="color:#e2e8f0">${esc(excObj.formula)}</strong></span>` : ""}
                  ${excObj.mw ? `<span>MW: <strong style="color:#38bdf8">${fmt(excObj.mw, 1)} g/mol</strong></span>` : ""}
                  ${excObj.cas ? `<span>CAS: <strong style="color:#a78bfa">${esc(excObj.cas)}</strong></span>` : ""}
                </div>
                ${excObj.smiles ? `
                  <div style="margin-top:4px;background:#050912;padding:3px 5px;border-radius:2px;border:1px solid #151f30;overflow-x:auto">
                    <span style="font-size:8px;color:#64748b;font-weight:600;display:block">CANONICAL SMILES</span>
                    <code style="font-size:9.5px;color:#34d399;font-family:monospace;word-break:break-all">${esc(excObj.smiles)}</code>
                  </div>
                ` : ""}
                <div style="color:#94a3b8;margin-top:3px"><strong>Chemistry:</strong> ${esc(excObj.chem)}</div>
                <div style="color:#cbd5e1;margin-top:3px"><strong>Processing Profile:</strong> ${esc(excObj.prop)}</div>
              </div>
              <div style="width:95px;height:85px;background:#050a14;border:1px solid #1a2538;border-radius:2px;display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0">
                ${renderVisualStructureSvg(excObj)}
              </div>
            </div>
          </div>
        </div>

        <!-- Compatibility Verdict & Mechanism Panel -->
        <div class="stack">
          <div class="panel" style="border-left:3px solid ${result.status === "incompatible" ? "#fb7185" : result.status === "caution" ? "#fbbf24" : "#34d399"}">
            <div class="panel-head">
              <h2>Compatibility Verdict</h2>
              <div>${statusBadge}</div>
            </div>
            
            <div style="font-size:13px;font-weight:700;color:#fff;margin-bottom:8px">
              ${esc(result.title)}
            </div>

            <!-- Reaction Scheme -->
            <div style="margin-bottom:10px">
              <div style="font-size:10px;font-weight:700;color:#38bdf8;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:3px">Reaction Scheme &amp; Pathway</div>
              <div style="font-size:11px;color:#38bdf8;font-family:monospace;background:#050c18;padding:6px 8px;border:1px solid #1e3a8a;border-radius:2px">
                ${esc(result.reactionScheme)}
              </div>
            </div>

            <!-- Molecular Mechanism -->
            <div style="margin-bottom:10px">
              <div style="font-size:10px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:3px">Chemical &amp; Molecular Mechanism</div>
              <div style="font-size:11.5px;color:#cbd5e1;line-height:1.5;background:#060b13;padding:8px;border:1px solid #1a2638">
                ${esc(result.mechanism)}
              </div>
            </div>

            <!-- Observed Degradation Products -->
            <div style="margin-bottom:10px">
              <div style="font-size:10px;font-weight:700;color:#fb7185;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:3px">Observed Degradation Products</div>
              <div style="font-size:11.5px;color:#fca5a5;background:rgba(251,113,133,0.06);padding:6px 8px;border:1px solid rgba(251,113,133,0.25)">
                ${esc(result.degradants)}
              </div>
            </div>

            
            <!-- Excipient Formulation Radar Chart -->
            <div style="margin-top:12px;background:#050914;border:1px solid #1a2538;padding:10px">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px">
                <span style="font-size:11px;font-weight:700;color:#38bdf8">Excipient Formulation Performance Radar</span>
                <span class="hint" style="font-size:9.5px">USP &lt;1059&gt; 5-Axis Index</span>
              </div>
              <div style="font-size:9.5px;color:#94a3b8;margin-bottom:6px">Evaluates excipient behavior across 5 physical axes (stability, moisture, compaction, lubrication, disintegration). A larger polygon indicates superior blending safety.</div>
              <canvas id="excCanvas" class="chart" style="width:100%;height:200px;display:block"></canvas>
            </div>

            <!-- Industrial Remedy -->
            <div>
              <div style="font-size:10px;font-weight:700;color:#34d399;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:3px">Recommended Formulation Substitution / Remedy</div>
              <div style="font-size:11.5px;color:#86efac;background:rgba(52,211,153,0.06);padding:8px;border:1px solid rgba(52,211,153,0.25);line-height:1.45">
                ${esc(result.mitigation)}
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    // Event listeners
    container.querySelector("#excApiSearch")?.addEventListener("input", (e) => {
      apiSearchTerm = e.target.value;
      render();
    });

    container.querySelector("#excApiSelect")?.addEventListener("change", (e) => {
      selectedApiId = e.target.value;
      render();
    });

    container.querySelectorAll("[data-exccat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        excCategoryFilter = btn.dataset.exccat;
        render();
      });
    });

    container.querySelector("#excSearch")?.addEventListener("input", (e) => {
      excSearchTerm = e.target.value;
      render();
    });

    container.querySelector("#excSelect")?.addEventListener("change", (e) => {
      selectedExcId = e.target.value;
      render();
    });

    // Structure Upload Binders
    drawExcRadar(container.querySelector("#excCanvas"), excObj, apiObj, result.status);

    const apiStEl = container.querySelector("#excApiStructStatus");
    if (apiStEl && apiUploadStatusHtml) apiStEl.innerHTML = apiUploadStatusHtml;
    const excStEl = container.querySelector("#excExcipientStructStatus");
    if (excStEl && excUploadStatusHtml) excStEl.innerHTML = excUploadStatusHtml;

    bindStructureUpload(container, "excApiStruct", (enriched) => {
      apiUploadStatusHtml = `<span style="color:#34d399">✓ Ingested API: <strong>${esc(enriched.name || "Custom Molecule")}</strong></span>`;
      const k = enriched.key;
      if (k && API_PRESETS[k]) {
        selectedApiId = k;
      } else {
        selectedApiId = "custom";
        const smiles = enriched.smiles || "";
        const liabilities = [];
        if (/N[CH3|H2|H]/.test(smiles)) liabilities.push("amine");
        if (/C(=O)O[C|c]/.test(smiles)) { liabilities.push("ester_alkaline"); liabilities.push("transesterification"); }
        if (/C(=O)c\d+c\(O\)|c1nc\d+c/i.test(smiles)) liabilities.push("cation_chelation");
        if (/S\(=O\)/.test(smiles)) liabilities.push("acid_labile");
        if (/C(=O)CO|c1cc\(O\)c\(O\)cc1/i.test(smiles)) liabilities.push("oxidation");
        if (!liabilities.length) liabilities.push("amine");

        API_PRESETS.custom = {
          id: "custom",
          name: enriched.name || "Custom Ingested Molecule",
          cls: enriched.class || "Uploaded API Substance",
          liabilities,
          desc: `Ingested substance. Formula: ${enriched.formula || "N/A"}, MW: ${fmt(enriched.mw || 0, 1)} g/mol. Liabilities: ${liabilities.join(", ")}.`,
          cid: enriched.cid,
          formula: enriched.formula,
          mw: enriched.mw,
          smiles: enriched.smiles,
        };
      }
      render();
    });

    bindStructureUpload(container, "excExcipientStruct", (enriched) => {
      excUploadStatusHtml = `<span style="color:#34d399">✓ Ingested Excipient: <strong>${esc(enriched.name || "Custom Excipient")}</strong></span>`;
      const k = enriched.key;
      if (k && EXCIPIENTS_DATA[k]) {
        selectedExcId = k;
      } else {
        selectedExcId = "custom_exc";
        const smiles = enriched.smiles || "";
        const liabilities = [];
        if (/O[C@H]1O[C@H]/.test(smiles)) liabilities.push("reducing_sugar");
        if (/\[Mg\+2\]|\[Ca\+2\]/.test(smiles)) liabilities.push("divalent_cation");
        if (/C(=O)O/.test(smiles)) liabilities.push("acidic_surface");
        if (/O=\[Si\]=O/.test(smiles)) liabilities.push("silanol_adsorption");
        if (!liabilities.length) liabilities.push("non_reducing_inert");

        EXCIPIENTS_DATA.custom_exc = {
          id: "custom_exc",
          name: enriched.name || "Custom Ingested Excipient",
          cat: "diluent",
          role: "Custom Formulation Adjuvant",
          chem: `Ingested chemical excipient. Formula: ${enriched.formula || "N/A"}, MW: ${fmt(enriched.mw || 0, 1)} g/mol.`,
          prop: "Custom profile evaluated against drug chemical liabilities.",
          formula: enriched.formula,
          mw: enriched.mw,
          cas: enriched.cas || "Custom",
          smiles: enriched.smiles,
          liabilities,
        };
      }
      render();
    });
  };

  const renderMatrixView = (container) => {
    const apis = Object.values(API_PRESETS);
    const excs = Object.values(EXCIPIENTS_DATA);

    let html = `
      <div class="panel">
        <div class="panel-head">
          <h2>Master API–Excipient Incompatibility Matrix</h2>
          <span class="hint">Click any cell to inspect exact mechanism</span>
        </div>
        <div style="overflow-x:auto">
          <table style="width:100%;border-collapse:collapse;font-size:10.5px">
            <thead>
              <tr style="border-bottom:1px solid #22314a;background:#0d1522">
                <th style="padding:6px;text-align:left;position:sticky;left:0;background:#0d1522;z-index:2">API Drug Substance</th>
                ${excs.map((e) => `<th style="padding:6px;text-align:center;min-width:70px;white-space:nowrap">${esc(e.name.split(" ")[0])}</th>`).join("")}
              </tr>
            </thead>
            <tbody>
              ${apis.map((a) => {
                return `
                  <tr style="border-bottom:1px solid #162032">
                    <td style="padding:6px;font-weight:700;position:sticky;left:0;background:#080e1a;z-index:1;white-space:nowrap">
                      ${esc(a.name)}
                      <div style="font-size:9px;color:#94a3b8;font-weight:normal">${esc(a.cls)}</div>
                    </td>
                    ${excs.map((e) => {
                      const res = checkCompatibility(a, e);
                      const bg = res.status === "incompatible" ? "rgba(251,113,133,0.25)" : res.status === "caution" ? "rgba(251,191,36,0.2)" : "rgba(52,211,153,0.12)";
                      const color = res.status === "incompatible" ? "#fb7185" : res.status === "caution" ? "#fbbf24" : "#34d399";
                      const sym = res.status === "incompatible" ? "🚨" : res.status === "caution" ? "⚠️" : "✓";
                      return `
                        <td style="padding:4px;text-align:center;background:${bg};cursor:pointer" title="${esc(a.name)} + ${esc(e.name)}: ${esc(res.title)}" data-cell-api="${a.id}" data-cell-exc="${e.id}">
                          <span style="color:${color};font-weight:700">${sym}</span>
                        </td>
                      `;
                    }).join("")}
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        </div>
        <div style="display:flex;gap:12px;margin-top:10px;font-size:10px;color:#94a3b8;align-items:center">
          <span><strong style="color:#fb7185">🚨 Incompatible:</strong> Severe degradation / inactivation</span>
          <span><strong style="color:#fbbf24">⚠️ Caution:</strong> Formulation / dissolution risk</span>
          <span><strong style="color:#34d399">✓ Compatible:</strong> Safe formulation pair</span>
        </div>
      </div>
    `;

    container.innerHTML = html;

    container.querySelectorAll("[data-cell-api]").forEach((td) => {
      td.addEventListener("click", () => {
        selectedApiId = td.dataset.cellApi;
        selectedExcId = td.dataset.cellExc;
        activeTab = "pair";
        render();
      });
    });
  };

  const renderBlendView = (container) => {
    const apiObj = API_PRESETS[selectedApiId] || API_PRESETS.fluoxetine;
    const excArray = Array.from(formulationExcs).map((id) => EXCIPIENTS_DATA[id]).filter(Boolean);

    const issues = [];
    excArray.forEach((exc) => {
      const res = checkCompatibility(apiObj, exc);
      if (res.status !== "compatible") {
        issues.push({ exc, res });
      }
    });

    const score = Math.max(0, 100 - issues.filter((i) => i.res.status === "incompatible").length * 40 - issues.filter((i) => i.res.status === "caution").length * 15);

    container.innerHTML = `
      <div class="layout-2 wide-left">
        <div class="stack">
          <div class="panel">
            <div class="panel-head"><h2>1. Target API Substance</h2></div>
            ${selectField("excBlendApi", "Active Drug", Object.entries(API_PRESETS).map(([k, v]) => ({ value: k, label: `${v.name} (${v.cls})` })), { value: selectedApiId })}
          </div>

          <div class="panel">
            <div class="panel-head"><h2>2. Formulation Excipient Selection</h2><span class="hint">${formulationExcs.size} selected</span></div>
            <div style="display:flex;flex-wrap:wrap;gap:4px;max-height:260px;overflow-y:auto;padding:6px;border:1px solid #162032;background:#080e1a">
              ${Object.values(EXCIPIENTS_DATA).map((e) => {
                const isChecked = formulationExcs.has(e.id);
                return `<button type="button" class="chip ${isChecked ? "cyan" : "gray"}" data-blend-exc="${e.id}" style="cursor:pointer;font-size:10px;padding:3px 7px">
                  ${isChecked ? "✓ " : ""}${esc(e.name)}
                </button>`;
              }).join("")}
            </div>
          </div>
        </div>

        <div class="stack">
          <div class="panel">
            <div class="panel-head">
              <h2>Formulation Safety Score</h2>
              <span class="mono" style="font-size:13px;font-weight:700;color:${score >= 80 ? "#34d399" : score >= 50 ? "#fbbf24" : "#fb7185"}">${score}%</span>
            </div>

            <div style="height:8px;background:#162032;margin-bottom:12px;overflow:hidden">
              <div style="height:100%;width:${score}%;background:${score >= 80 ? "#34d399" : score >= 50 ? "#fbbf24" : "#fb7185"};transition:width .3s"></div>
            </div>

            ${issues.length === 0 ? `
              <div style="padding:16px;background:rgba(52,211,153,0.08);border:1px solid #34d399;color:#86efac;font-size:11.5px;line-height:1.5">
                ✅ <strong>Zero Incompatibilities Detected:</strong> All ${formulationExcs.size} selected excipients demonstrate robust chemical and physical compatibility with ${esc(apiObj.name)}. Standard direct compression or wet granulation can proceed safely.
              </div>
            ` : `
              <div style="font-size:11px;font-weight:700;color:#fb7185;margin-bottom:8px">
                Detected ${issues.length} Formulation Conflict${issues.length === 1 ? "" : "s"}:
              </div>
              <div style="display:flex;flex-direction:column;gap:8px">
                ${issues.map((iss) => `
                  <div style="padding:8px;background:#0d1522;border-left:3px solid ${iss.res.status === "incompatible" ? "#fb7185" : "#fbbf24"};border-top:1px solid #1e293b;border-right:1px solid #1e293b;border-bottom:1px solid #1e293b">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px">
                      <strong style="color:#fff;font-size:11.5px">${esc(iss.exc.name)}</strong>
                      <span class="chip ${iss.res.status === "incompatible" ? "rose" : "amber"}" style="font-size:9.5px">${iss.res.status.toUpperCase()}</span>
                    </div>
                    <div style="font-size:10.5px;color:#fca5a5;margin-bottom:4px">${esc(iss.res.title)}: ${esc(iss.res.degradants)}</div>
                    <div style="font-size:10.5px;color:#86efac"><strong>Remedy:</strong> ${esc(iss.res.mitigation)}</div>
                  </div>
                `).join("")}
              </div>
            `}
          </div>
        </div>
      </div>
    `;

    container.querySelector("#excBlendApi")?.addEventListener("change", (e) => {
      selectedApiId = e.target.value;
      render();
    });

    container.querySelectorAll("[data-blend-exc]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.blendExc;
        if (formulationExcs.has(id)) formulationExcs.delete(id);
        else formulationExcs.add(id);
        render();
      });
    });
  };

  render();
}
