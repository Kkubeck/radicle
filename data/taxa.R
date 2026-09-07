# HTP Seed Game -- 40-taxon dormancy reference
# Source: knowledge/htp-dormancy-reference.md, Kevin Kubeck, Aug 28 2026
# Baskin & Baskin dormancy classification system (2004)

TAXA_DB <- data.frame(

  id = 1:40,

  genus = c(
    # PD (1-8)
    "Acer", "Acer", "Acer", "Asclepias", "Asclepias",
    "Helianthus", "Helianthus", "Liatris",
    # MD (9-16)
    "Aquilegia", "Enemion", "Apium", "Daucus", "Pastinaca",
    "Pulsatilla", "Aquilegia", "Pulsatilla",
    # MPD (17-24)
    "Trillium", "Asarum", "Jeffersonia", "Delphinium",
    "Erythronium", "Osmorhiza", "Lomatium", "Paeonia",
    # PY (25-32)
    "Baptisia", "Lupinus", "Lupinus", "Amorpha",
    "Iliamna", "Sphaeralcea", "Gleditsia", "Gymnocladus",
    # PY+PD (33-40)
    "Cercis", "Ceanothus", "Ceanothus", "Tilia",
    "Tilia", "Geranium", "Rhus", "Lupinus"
  ),

  species = c(
    # PD
    "saccharum", "glabrum", "pennsylvanicum", "tuberosa", "viridiflora",
    "maximiliani", "petiolaris", "ligulistylis",
    # MD
    "flavescens", "biternatum", "graveolens", "carota", "sativa",
    "vernalis", "buergeriana", "tonkangensis",
    # MPD
    "grandiflorum", "canadense", "diphylla", "tricorne",
    "americanum", "claytonii", "dissectum", "ostii",
    # PY
    "australis", "polyphyllus", "sericeus", "fruticosa",
    "rivularis", "munroana", "triacanthos", "dioicus",
    # PY+PD
    "canadensis", "velutinus", "sanguineus", "americana",
    "cordata", "carolinianum", "aromatica", "arbustus"
  ),

  taxon = c(
    # PD
    "Acer saccharum", "Acer glabrum", "Acer pennsylvanicum",
    "Asclepias tuberosa", "Asclepias viridiflora",
    "Helianthus maximiliani", "Helianthus petiolaris", "Liatris ligulistylis",
    # MD
    "Aquilegia flavescens", "Enemion biternatum",
    "Apium graveolens", "Daucus carota", "Pastinaca sativa",
    "Pulsatilla vernalis", "Aquilegia buergeriana", "Pulsatilla tonkangensis",
    # MPD
    "Trillium grandiflorum", "Asarum canadense", "Jeffersonia diphylla",
    "Delphinium tricorne", "Erythronium americanum", "Osmorhiza claytonii",
    "Lomatium dissectum", "Paeonia ostii",
    # PY
    "Baptisia australis", "Lupinus polyphyllus", "Lupinus sericeus",
    "Amorpha fruticosa", "Iliamna rivularis", "Sphaeralcea munroana",
    "Gleditsia triacanthos", "Gymnocladus dioicus",
    # PY+PD
    "Cercis canadensis", "Ceanothus velutinus", "Ceanothus sanguineus",
    "Tilia americana", "Tilia cordata", "Geranium carolinianum",
    "Rhus aromatica", "Lupinus arbustus"
  ),

  family = c(
    # PD
    "Sapindaceae", "Sapindaceae", "Sapindaceae",
    "Apocynaceae", "Apocynaceae",
    "Asteraceae", "Asteraceae", "Asteraceae",
    # MD
    "Ranunculaceae", "Ranunculaceae",
    "Apiaceae", "Apiaceae", "Apiaceae",
    "Ranunculaceae", "Ranunculaceae", "Ranunculaceae",
    # MPD
    "Melanthiaceae", "Aristolochiaceae", "Berberidaceae",
    "Ranunculaceae", "Liliaceae", "Apiaceae",
    "Apiaceae", "Paeoniaceae",
    # PY
    "Fabaceae", "Fabaceae", "Fabaceae", "Fabaceae",
    "Malvaceae", "Malvaceae",
    "Fabaceae", "Fabaceae",
    # PY+PD
    "Fabaceae", "Rhamnaceae", "Rhamnaceae",
    "Malvaceae", "Malvaceae",
    "Geraniaceae", "Anacardiaceae", "Fabaceae"
  ),

  dormancy_class = c(
    rep("PD",    8),
    rep("MD",    8),
    rep("MPD",   8),
    rep("PY",    8),
    rep("PY_PD", 8)
  ),

  dormancy_level = c(
    # PD: level not specified for all eight
    rep("not specified", 8),
    # MD
    "not specified",        # Aquilegia flavescens (reported MD)
    "not specified",        # Enemion biternatum
    "not specified",        # Apium graveolens
    "not specified",        # Daucus carota
    "variable (MD or MPD)", # Pastinaca sativa: lots vary
    "not specified",        # Pulsatilla vernalis
    "not specified",        # Aquilegia buergeriana
    "not specified",        # Pulsatilla tonkangensis
    # MPD
    "deep simple double",   # Trillium grandiflorum
    "deep-simple epicotyl", # Asarum canadense
    "deep simple",          # Jeffersonia diphylla
    "deep complex",         # Delphinium tricorne
    "nondeep complex",      # Erythronium americanum
    "nondeep complex",      # Osmorhiza claytonii
    "deep complex",         # Lomatium dissectum
    "deep simple epicotyl", # Paeonia ostii
    # PY
    "not specified",              # Baptisia australis
    "expression varies among seeds", # Lupinus polyphyllus
    "not specified",              # Lupinus sericeus
    "not specified",              # Amorpha fruticosa
    "not specified",              # Iliamna rivularis
    "not specified",              # Sphaeralcea munroana
    "not specified",              # Gleditsia triacanthos
    "not specified",              # Gymnocladus dioicus
    # PY+PD
    "not specified",          # Cercis canadensis
    "not specified",          # Ceanothus velutinus
    "not specified",          # Ceanothus sanguineus
    "not specified",          # Tilia americana
    "variable (PY+PD or PD)", # Tilia cordata: lots vary
    "shallow nondeep PD",     # Geranium carolinianum
    "nondeep PD",             # Rhus aromatica
    "not specified"           # Lupinus arbustus
  ),

  treatment = c(
    # PD
    "72 d cold moist, germinate ~5C",
    "~180 d cold moist",
    "90-180 d cold moist, germinate ~5C",
    "~60 d cold moist, then 18-21C",
    "~30 d cold moist, then 18-21C",
    "~56 d cold moist, then ~30/15C alternating",
    "~42 d cold moist, then ~21C",
    "~150 d cold moist, then 18-21C",
    # MD
    "1000 ppm GA3 + 60 d cold (operational protocol)",
    "Moist, ~15/6-20/10C; embryo grows without dormancy-breaking treatment",
    "Moist germination; allow embryo enlargement; avoid excessive heat",
    "Moist, moderate temperatures; embryo growth precedes radicle emergence",
    "Test untreated lot first; some lots require additional dormancy release",
    "Fresh moist sowing, suitable moderate temperatures; no obligatory stratification",
    "Fresh moist incubation; high germination within ~30 d reported",
    "Fresh moist incubation; high germination within ~30 d reported",
    # MPD
    "Sequential seasonal warm/cold cycles; ~2 winters + 1 summer before emergence",
    "Warm summer, radicle emergence, cold winter, shoot emergence",
    "Warm, moderate autumn for embryo growth, cold stratification",
    "~10-12 wk cold near 5C; embryo grows during cold",
    "Warm strat, cold strat, cool germination",
    "~2-12 wk warm, prolonged cold; experimental max ~24 wk cold",
    "Prolonged cold ~3-6C; embryo grows during cold; GA3 does not replace it",
    "Warm, radicle emergence, cold, shoot emergence",
    # PY
    "Scarify, germinate ~25/10C",
    "Mechanical scarification, imbibe, sow",
    "Mechanical/acid or controlled hot-water scarification, sow",
    "Scarify hard-seed fraction, warm germination",
    "Mechanical or boiling-water scarification; short cold can improve",
    "Mechanical or boiling-water scarification; no cold requirement demonstrated",
    "Nick/mechanical or acid scarification, warm germination",
    "Mechanical/acid/hot-water scarification, imbibe, sow",
    # PY+PD
    "Scarify, 35-56 d cold moist, ~21C",
    "Hot water/acid scarify, 60-90 d cold moist",
    "Brief 80-90C water treatment, soak, ~90 d cold",
    "Scarify, ~90 d cold moist",
    "Coat treatment, warm strat, prolonged cold strat",
    "Short dry after-ripening removes PD; break PY by scarification/heat",
    "Scarify, ~1-12 wk cold, often ~30-90 d operationally",
    "Mechanical/pneumatic scarification; physiological component needs lot-specific treatment"
  ),

  na_native = c(
    # PD
    TRUE,  TRUE,  TRUE,  TRUE,  TRUE,  TRUE,  TRUE,  TRUE,
    # MD
    TRUE,  TRUE,  FALSE, FALSE, FALSE, FALSE, FALSE, FALSE,
    # MPD
    TRUE,  TRUE,  TRUE,  TRUE,  TRUE,  TRUE,  TRUE,  FALSE,
    # PY
    TRUE,  TRUE,  TRUE,  TRUE,  TRUE,  TRUE,  TRUE,  TRUE,
    # PY+PD
    TRUE,  TRUE,  TRUE,  TRUE,  FALSE, TRUE,  TRUE,  TRUE
  ),

  bc_native = c(
    # PD
    FALSE, TRUE,  FALSE, FALSE, FALSE, FALSE, FALSE, FALSE,
    # MD
    TRUE,  FALSE, FALSE, FALSE, FALSE, FALSE, FALSE, FALSE,
    # MPD
    FALSE, FALSE, FALSE, FALSE, FALSE, FALSE, TRUE,  FALSE,
    # PY
    FALSE, TRUE,  TRUE,  FALSE, TRUE,  TRUE,  FALSE, FALSE,
    # PY+PD
    FALSE, TRUE,  TRUE,  FALSE, FALSE, FALSE, FALSE, FALSE
  ),

  nursery_relevance = c(
    # PD
    "High", "High", "Medium", "High", "Medium", "High", "Medium", "High",
    # MD: Aquilegia buergeriana listed as "Medium-High"; rounded to "High"
    "High", "High", "High", "Medium", "Medium", "High", "High", "Medium",
    # MPD
    "Very high", "Very high", "High", "High",
    "Very high", "High", "Very high", "Very high",
    # PY
    "Very high", "Very high", "Very high", "High",
    "Very high", "Very high", "Very high", "Very high",
    # PY+PD
    "Very high", "Very high", "Very high", "Very high",
    "Very high", "Medium", "High", "Medium"
  ),

  caution = c(
    # PD (1-8): no cautions
    NA, NA, NA, NA, NA, NA, NA, NA,
    # MD (9-16)
    "NPN calls it MD, but protocol uses 1000 ppm GA3 + 60 d cold; more intervention than pure MD requires", # 9
    NA,  # 10
    NA,  # 11
    NA,  # 12
    "Individual plants/lots can produce both MD and MPD diaspores", # 13
    NA,  # 14
    NA,  # 15
    NA,  # 16
    # MPD (17-24): no cautions flagged in source
    NA, NA, NA, NA, NA, NA, NA, NA,
    # PY (25-32)
    NA,  # 25
    NA,  # 26
    NA,  # 27
    NA,  # 28
    "Impermeable coat establishes PY; boiling-water scarification + 28 d cold improved germination, but embryo response only suggests possible physiological dormancy; insufficient to promote to PY+PD", # 29
    NA,  # 30
    NA,  # 31
    NA,  # 32
    # PY+PD (33-40)
    NA,  # 33
    NA,  # 34
    NA,  # 35
    NA,  # 36
    "Lots may have PY+PD or PD alone",                                                                        # 37
    "Fresh seeds have PY + shallow nondeep PD, but PD disappears during short dry after-ripening",            # 38
    NA,  # 39
    "Research-grade, not canonical Baskin example"                                                            # 40
  ),

  stringsAsFactors = FALSE
)
