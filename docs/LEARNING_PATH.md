# UFUQ learning path: six phases from the turning sky to the Qibla

**State (2026-11-29):** designed and implemented on the owner's request; every text and
scenario is `REVIEW_REQUIRED` for educational and cultural review. Data:
`data/curation/learning-path/learning-path.v1.json` and the phase routes in
`data/curation/routes/routes.v1.json`.

## Why this order

The plan follows three findings and one practice:

1. **Earth-based observation first, then the space-based explanation, then both
   together.** Learners of all ages find the sky's daily motion hard, and teaching only
   one frame of reference gives weaker explanations (Plummer & Krajcik, 2010; Plummer
   et al., 2011; Plummer, 2014). Phase 1 therefore shows the sky turning from where the learner
   stands, and then the same motion as the Earth turning.
2. **Star hopping.** Beginners learn the sky by starting from a bright, easily recognised
   pattern and moving to its neighbours, one step at a time, rather than matching the
   whole sky to a chart. Each phase adds one figure and one hop.
3. **Worked examples, then fading support** (the report's Table 2-5): every phase opens
   with a taught walkthrough, then assesses with lines but no names, then without lines.
4. **Varied practice.** A figure seen only at one hour and one season is not yet learned.
   Each phase assesses in several scenarios (dates and hours), where its figure stands at
   a different height and tilt.

**The anwāʾ sources decide the content:** al-Jady is the star "that does not move" and by
which the way and the qibla are found (Ibn Qutayba, §170); al-Farqadān lead along the
lesser Banāt Naʿsh to al-Jady (§170); al-Abyaḍ faces al-Jady "a spear's length away"
(§178); al-Jady ahead means north and Suhayl ahead means south (§216); historical qibla
rules belonged to their own place (§218, §219). See
`references/syntheses/anwa-general-knowledge.md` and `anwa-navigation-relationships.md`.

**A fact of the place:** at UMPSA Pekan (3.5° N) Banāt Naʿsh and Dhāt al-Kursī are never
above the horizon at the same time. They stand on opposite sides of al-Jady and both pass
below the horizon, so they take turns: Dhāt al-Kursī in the evenings from October to
January, Banāt Naʿsh from March to May. That is why there are two helper figures, and why
each is assessed in its own season.

## Rule for every text: relative, never regional

Every explanation is written for the scenario's own place and time and is filled in by
the server: the latitude, how high al-Jady stands, which helper figure is up and why, and
the Qibla bearing from True North. No text states a fact that holds only in one country
(for example a qibla rule for Iraq or Arabia). Historical rules appear only as history,
with their place named, to teach that the star–qibla relation depends on where you stand.

## The phases

The ring beside each phase in the sidebar shows the learner's estimated mastery of the
phase's skill (BKT), full at the 0.85 threshold. Phases are taken in order; a later phase
can be opened at any time, but the next recommended phase is highlighted.

| Phase | Title | Skill (ring) | New idea | Hop learned | Assessed in |
| --- | --- | --- | --- | --- | --- |
| 1 | The turning sky | KC-03 Locate al-Jady | The sky turns around one still point; al-Jady stays | none: al-Jady itself | every scenario |
| 2 | Banāt Naʿsh | KC-01 Identify Banāt Naʿsh | A bright pattern points the way | Banāt Naʿsh → al-Farqadān → al-Jady | March to May evenings |
| 3 | Dhāt al-Kursī | KC-02 Recognise Dhāt al-Kursī | The other helper, on the other side of the pole | Dhāt al-Kursī → Kawkabā al-Firq (al-Abyaḍ) → al-Jady | October to January evenings |
| 4 | True North and the four directions | KC-04 Estimate True North | A star is not a direction: drop to the horizon | al-Jady → True North; north ahead, south behind, east right, west left | every scenario |
| 5 | The Qibla | KC-05 Derive the Qibla | The Qibla is an angle from True North, different for every place | True North → the Qibla of this place | every scenario |
| 6 | The whole way | all five skills | Choose the helper that is up tonight; no help | any helper → al-Jady → True North → Qibla | every scenario |

### Phase 1: The turning sky

**Goal:** the learner can explain that the whole sky turns once a day around one point
near al-Jady, and can find al-Jady.

Walkthrough:

1. **The sky as a globe.** Orthographic view centred on the celestial pole, the ground
   removed, the star globe turning (one day in 24 seconds), with al-Jady named near its centre. Text: the stars do
   not move by themselves; the Earth turns once a day, so the whole sky seems to turn the
   other way around one point.
2. **Rising and setting.** The horizon view facing east, then west, in time-lapse: stars
   rise on the east side and set on the west side, like the sun.
3. **The still star.** The view centred on al-Jady while the sky turns: every star
   circles, al-Jady barely moves (§170: "it does not move"). It is about 0.6° from the
   pole today (computed, GK-02).
4. **How high al-Jady stands here.** al-Jady stands above the north horizon at about the
   same angle as the observer's latitude (GK-04), filled in for the scenario. At UMPSA
   Pekan it reads: "at latitude 3.5° N, al-Jady stands about 3.9° above the northern
   horizon … That is low, so haze, trees or buildings can hide it. The next phases teach
   bright figures that lead the eye to it."

Assessment: put the circle on al-Jady (KC-03).

### Phase 2: Banāt Naʿsh

**Goal:** recognise greater Banāt Naʿsh in different positions and hop from it to al-Jady.

Walkthrough: Banāt Naʿsh al-Kubrā (the bier and the three daughters, §171) → the pointer
line through its two front stars (a modern teaching aid, labelled) → al-Farqadān, the two
leading stars of the lesser Banāt Naʿsh (§170) → al-Jady. Relative text: when Banāt Naʿsh
is up at this place and time, and that it turns around al-Jady during the night.

Assessment, in three scenarios (mid-March 22:00, mid-April 22:00, mid-May 20:00): find
Banāt Naʿsh (KC-01), then al-Jady (KC-03).

### Phase 3: Dhāt al-Kursī

**Goal:** recognise the W of Dhāt al-Kursī and hop from it to al-Jady when Banāt Naʿsh is
down.

Walkthrough: Dhāt al-Kursī (al-Ṣūfī's chair; the anwāʾ hand al-Kaff al-Khaḍīb, §40) →
Kawkabā al-Firq with al-Abyaḍ, which "faces al-Jady about a spear's length away" (§178)
→ the guide line → al-Jady. Relative text: it stands on the opposite side of al-Jady from
Banāt Naʿsh, so when one is down the other is usually up.

Assessment, in four scenarios (mid-October 22:00, mid-November 21:00, mid-December 20:00,
10 January 20:00): find Dhāt al-Kursī (KC-02), then al-Jady (KC-03).

### Phase 4: True North and the four directions

**Goal:** face True North from al-Jady, and name the other directions from it.

Walkthrough: al-Jady → straight down to the horizon: True North (al-Jady is the star;
True North is the direction below it) → with north ahead, south is behind, east on the
right and west on the left (§216: al-Jady ahead means north; Suhayl, when it is up,
stands in the south) → the compass ring with the four letters.

Assessment, in every scenario: face True North (KC-04); compass letters and the ring only
while the skill is guided.

### Phase 5: The Qibla

**Goal:** turn from True North to the Qibla of the scenario's place.

Walkthrough: True North → the Qibla is the shortest way over the Earth to the Kaaba, so
its angle from north is different for every place (filled in: "here 292° from True North,
about 68° to the west of north") → history: the anwāʾ writers gave qibla rules for their
own lands, such as al-Jady on the right shoulder in Iraq (§218), which do not hold
elsewhere → the green Qibla line on the compass ring.

Assessment, in every scenario: face True North (KC-04), then the Qibla (KC-05); the
cardinal letters are shown once north is found; the ring is removed once the skill is
mastered.

### Phase 6: The whole way

**Goal:** from a sky with no help, choose the helper that is up, reach al-Jady, face True
North and then the Qibla.

No new walkthrough (the learner may replay any phase). The server chooses the route the
scenario allows (Dhāt al-Kursī or Banāt Naʿsh). Assessed in every scenario; the ring
shows the lowest of the five skills.

## How it is built

- Data: `learning-path.v1.json` (phases), the phase routes `route-phase1-turning-sky` …
  `route-phase5-qibla` in `routes.v1.json`, and seven scenarios in `scenarios.v1.json`.
  Phase 6 uses the two full routes.
- Server: a lesson or walkthrough request may name a `phaseId`; only that phase's routes
  are candidates (IMP-026). Placeholders are filled for the scenario (IMP-026 lists them).
- Web: the "Learning path" panel on the explorer (one ring per phase); a phase opens its
  walkthrough, then the assessment. The turning sky is `SkyCanvas`'s `turn` property.
- Checked on the real sky (review preview) on 2026-11-29: phases 1, 4, 5 and 6 open in
  every scenario; phase 2 only in March to May; phase 3 only in October to January.

## Review of the plan (2026-11-29)

| Check | Result |
| --- | --- |
| Every phase starts from what the learner already knows | Yes: 1 needs nothing; 2 and 3 end at al-Jady from phase 1; 4 starts at al-Jady; 5 starts at True North; 6 combines. |
| One new idea per phase | Yes (table above). Phase 4 adds the four directions only as a consequence of facing north. |
| Earth-based and space-based frames | Phase 1 shows both: the globe view (space-based) and the horizon time-lapse (Earth-based). |
| Only the figures used are taught | Yes: al-Jady, Banāt Naʿsh (with al-Farqadān), Dhāt al-Kursī (with Kawkabā al-Firq and al-Abyaḍ), Suhayl only as the south marker. |
| Varied scenarios per phase | Phases 2–3: three or four dates in the figure's season; phases 1, 4–6: all seven scenarios. |
| No regional claims | Each place-dependent value is computed for the scenario; Iraqi qibla rules appear only as named history. |
| Support fades with mastery | Yes, per skill, as already implemented (report Table 2-5). |
| Cited claims | Each cultural statement carries its § or line locator; modern teaching aids are labelled as such. |
| Known gaps | Only UMPSA Pekan is an approved observer; adding further places needs sourced observer records. The modern pointer rule is not in the anwāʾ texts and stays labelled modern. |

## Further reading the owner may acquire (optional)

None is required for this plan. They would strengthen later lesson texts:

- H. A. Rey, *The Stars: A New Way to See Them* (Houghton Mifflin, in print): the classic
  beginner's method of learning figures and hops; useful for wording and figure order.
- P. Kunitzsch and T. Smart, *A Dictionary of Modern Star Names* (Sky Publishing, 2006):
  origins of the Arabic star names, a check for card texts.
- D. A. King, *Islamic Astronomy and Geography* (Ashgate Variorum, 2012) or his studies
  of qibla determination: historical qibla methods, for the phase 5 history text.

## References

- Plummer, J. D., & Krajcik, J. (2010). Building a learning progression for celestial
  motion: Elementary levels from an earth-based perspective. *Journal of Research in
  Science Teaching, 47*(7), 768–787. https://doi.org/10.1002/tea.20355
- Plummer, J. D., Wasko, K. D., & Slagle, C. (2011). Children learning to explain daily
  celestial motion: Understanding astronomy across moving frames of reference.
  *International Journal of Science Education, 33*(14), 1963–1992.
  https://doi.org/10.1080/09500693.2010.537707
- Plummer, J. D. (2014). Spatial thinking as the dimension of progress in an astronomy
  learning progression. *Studies in Science Education, 50*(1), 1–45.
  https://doi.org/10.1080/03057267.2013.869039
- Ibn Qutayba, *Kitāb al-Anwāʾ* (§ numbers as printed in the local text).
- al-Ṣūfī, *Ṣuwar al-Kawākib al-Thābita*, chapter Dhāt al-Kursī.
