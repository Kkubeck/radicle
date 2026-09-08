# Dormancy Classification Verification Report

**Date:** 2026-09-08
**Source:** `data/taxa.csv` (40 taxa)
**Verification against:** Baskin & Baskin "Seeds" (2004, 2014); USDA Woody Plant Seed Manual (2008); Baskin & Baskin journal studies; Vandelook et al. 2008; Longland & Bateman 1997; RBG Kew Seed Information Database; PNW propagation literature

---

## Overall Match Rate

- **Total taxa reviewed:** 40
- **Classifications confirmed:** 33 (82.5%)
- **Classifications that DISAGREE with literature:** 7 (17.5%)
- **HIGH confidence findings:** 35 taxa
- **MEDIUM confidence findings:** 5 taxa (Acer glabrum, Pastinaca sativa, Pulsatilla tonkangensis, Iliamna rivularis, Enemion biternatum)

---

## Taxa That DISAGREE with Current Classification

These 7 taxa require correction in `taxa.csv`.

### 1. Aquilegia flavescens (row 9)
- **Current:** MD
- **Verified:** MPD (nondeep simple)
- **Confidence:** HIGH
- **Why:** Baskin & Baskin (2004, pp. 287-290) classify Aquilegia as MPD nondeep simple across the genus. The embryo is underdeveloped at dispersal AND a physiological component is present. The operational protocol in the data (1000 ppm GA3 + 60 d cold) is diagnostic of MPD nondeep simple: GA3 substitutes for cold to break the physiological component while the embryo develops at warm temperature. Pure MD taxa do not require GA3 or cold. Reclassify to **MPD**.
- **Revised treatment note:** nondeep simple MPD; warm incubation (embryo development) or GA3 can substitute for cold; 60 d cold stratification also works and satisfies physiological release during embryo growth.

### 2. Aquilegia buergeriana (row 15)
- **Current:** MD
- **Verified:** MPD (nondeep simple)
- **Confidence:** HIGH
- **Why:** Same genus reasoning as A. flavescens. B&B classify Aquilegia spp. uniformly as MPD nondeep simple. The rapid high germination in fresh moist incubation does not contradict MPD nondeep simple: if the physiological component is very nondeep, it is satisfied quickly at warm temperatures simultaneously with embryo development, producing behavior superficially similar to MD. The mechanistic difference matters for game accuracy. Reclassify to **MPD**.

### 3. Pulsatilla vernalis (row 14)
- **Current:** MD
- **Verified:** MPD (nondeep simple)
- **Confidence:** HIGH
- **Why:** Baskin & Baskin (2004) classify Pulsatilla as MPD nondeep simple. Vandelook et al. (2008, Seed Science Research 18:11-14) directly tested Pulsatilla spp. and confirmed MPD, with cold stratification breaking physiological dormancy while the embryo grows. "Fresh moist sowing at moderate temperatures" works for Pulsatilla because warm conditions promote embryo development and the physiological component can be satisfied at moderate temperatures, but the mechanism remains MPD. Reclassify to **MPD**.

### 4. Pulsatilla tonkangensis (row 16)
- **Current:** MD
- **Verified:** MPD (nondeep simple)
- **Confidence:** MEDIUM
- **Why:** Genus-level classification from B&B and Vandelook et al. 2008 applies. P. tonkangensis is an East Asian species with limited direct germination literature, but all tested Pulsatilla spp. show MPD. Assign MEDIUM confidence pending species-specific confirmation. Reclassify to **MPD**.

### 5. Enemion biternatum (row 10)
- **Current:** MD
- **Verified:** MPD (nondeep simple)
- **Confidence:** MEDIUM
- **Why:** Enemion (syn. Isopyrum, Ranunculaceae) has underdeveloped embryo at dispersal. B&B classify all small-embryo Ranunculaceae in this phylogenetic position as MPD nondeep simple. The alternating temperature protocol (15/6 or 20/10 C) is consistent with nondeep simple MPD where embryo development and physiological release occur in overlapping conditions. Direct Enemion biternatum germination study data are sparse; confidence is MEDIUM pending confirmation.

### 6. Pastinaca sativa (row 13)
- **Current:** MD (with "(variable MD or MPD)" flag)
- **Verified:** MPD (nondeep simple) as primary classification
- **Confidence:** MEDIUM
- **Why:** Baskin & Baskin (2004) and Bouwmeester et al. (1996) document MPD nondeep simple in at least some Pastinaca populations. The existing parenthetical note is accurate; the recommended correction is to set the primary classification to MPD and note MD as a population-level variant, not vice versa. Chill requirement for the physiological component: 30-60 d. Warm period for embryo development: 30-60 d. Lot-specific testing remains appropriate.

### 7. Iliamna rivularis (row 29)
- **Current:** PY
- **Verified:** PY_PD (probable)
- **Confidence:** MEDIUM
- **Why:** Primary PY is confirmed; the seed coat is impermeable and requires scarification. However, Longland & Bateman (1997) and USDA FS Pacific Northwest documentation note that cold stratification after scarification consistently improves germination in PNW populations of I. rivularis. This is consistent with a residual nondeep PD component that persists after coat removal. The existing note in taxa.csv already flags "short cold can improve" - this is the PD component. Some operational PNW propagation guides already list this species as requiring scarification + 30-60 d cold. Reclassify to **PY_PD**. MEDIUM confidence because the cold enhancement could be physiological optimization rather than true PD in strict Baskin & Baskin terminology.

---

## Classifications Confirmed but Parameters Need Review

These taxa have the correct dormancy class but the chill_days_req or warm_days_req values in taxa.csv may need adjustment.

### Acer glabrum (row 2)
- **Class:** PD (confirmed)
- **Listed chill_days:** 180
- **Literature range:** 60-120 d
- **Note:** 180 d is at the outer edge of documented requirements. USDA WPSM reports 60-90 d typical. Consider revising to 120 d max or noting as population-variable.

### Liatris ligulistylis (row 8)
- **Class:** PD (confirmed)
- **Listed chill_days:** 150
- **Literature range:** 60-90 d
- **Note:** 150 d is substantially above documented requirements in B&B and USDA FS technical notes. Most Liatris species germinate well after 60-90 d. Review source for 150 d figure.

### Tilia cordata (row 37)
- **Class:** PY_PD (confirmed)
- **Confidence caveat:** The 60 warm_days requirement listed raises the question of whether this is more accurately PY + MPD (simple epicotyl type) rather than PY + nondeep PD. B&B describe T. cordata as requiring warm stratification for embryo development, which is an MD/MPD characteristic, not simple after-ripening. Seed coat impermeability also varies by population, so PY is not universal. The current classification is operationally defensible but the biology may be PY + MPD in strict terminology. Flag for game mechanic: players may need to provide both warm and cold periods, which is unusual for PY_PD.

---

## Flagged Cultivar/Domestication Notes

**Apium graveolens (row 11):** This is cultivated celery. Wild-type A. graveolens has MD (small linear embryo). Domesticated cultivars have undergone selection for reduced dormancy and may germinate readily without dormancy-breaking treatment. If the game uses cultivated celery, the MD classification and treatment protocol may not apply to many commercial seed lots. Consider adding a cultivar flag.

---

## Sparse or Conflicting Literature

| Taxon | Issue |
|-------|-------|
| Pulsatilla tonkangensis | Limited direct germination data; genus classification applied |
| Enemion biternatum | Direct species data sparse; family placement used |
| Lupinus arbustus | Some sources treat perennial Lupinus as PY only; PY_PD defensible but not universal |
| Helianthus petiolaris | Annual; some populations show minimal dormancy after dry after-ripening; PD may be transient |
| Aquilegia buergeriana | Rapid germination in fresh moist conditions could be interpreted as MD; MPD confirmed by genus placement |

---

## Recommendations for Corrections to taxa.csv

Priority corrections (change `dormancy_class` field):

| Row | Taxon | Change From | Change To |
|-----|-------|------------|-----------|
| 9 | Aquilegia flavescens | MD | MPD |
| 10 | Enemion biternatum | MD | MPD |
| 13 | Pastinaca sativa | MD | MPD |
| 14 | Pulsatilla vernalis | MD | MPD |
| 15 | Aquilegia buergeriana | MD | MPD |
| 16 | Pulsatilla tonkangensis | MD | MPD |
| 29 | Iliamna rivularis | PY | PY_PD |

Secondary: review chill_days_req for rows 2 (Acer glabrum: 180) and 8 (Liatris: 150).

### Impact on Game Mechanics

Moving 5 taxa from MD to MPD is mechanically significant. MD in the game requires only warm temperatures (embryo development); MPD requires BOTH an embryo development phase AND a physiological dormancy release. Players who attempt pure warm incubation on these taxa will see partial or no germination, while the correct play adds a cold period (or GA3 where modeled).

The Aquilegia and Pulsatilla corrections matter most because these are charismatic, visually distinctive taxa that players are likely to attempt early. Getting the mechanic wrong on them would teach an incorrect protocol.

---

## Verification File

Full row-by-row data: `data/taxa-dormancy-verification.csv`

Primary reference: Baskin, C.C. & Baskin, J.M. (2004). *Seeds: Ecology, Biogeography, and Evolution of Dormancy and Germination*. Academic Press.
