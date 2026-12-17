# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: scenario-d.spec.ts >> Szenario D — Persistenz >> D2 Vergleich Modell+Animationen nach Wiederoeffnen (Projektinhalt == Editor-Dokument)
- Location: specs/scenario-d.spec.ts:57:7

# Error details

```
Error: expect(locator).toHaveCount(expected) failed

Locator:  locator('section[aria-label="Animationen"] .ml-animlist__item')
Expected: 22
Received: 21
Timeout:  15000ms

Call log:
  - Expect "toHaveCount" locator('section[aria-label="Animationen"] .ml-animlist__item') with timeout 15000ms
  - waiting for locator('section[aria-label="Animationen"] .ml-animlist__item')
    34 × locator resolved to 21 elements
       - unexpected value "21"

```

# Page snapshot

```yaml
- generic [ref=e2]:
  - banner [ref=e3]:
    - link "MoodLab" [ref=e4] [cursor=pointer]:
      - /url: /
    - navigation "Hauptnavigation" [ref=e9]:
      - link "Start" [ref=e10] [cursor=pointer]:
        - /url: /
      - link "Animationen" [ref=e11] [cursor=pointer]:
        - /url: /library
      - link "Editor" [ref=e12] [cursor=pointer]:
        - /url: /editor
      - link "Import" [ref=e13] [cursor=pointer]:
        - /url: /import
      - link "MCP" [ref=e14] [cursor=pointer]:
        - /url: /mcp
      - link "Status" [ref=e15] [cursor=pointer]:
        - /url: /status
    - button "Hell" [ref=e16] [cursor=pointer]
  - main [ref=e21]:
    - generic [ref=e22]:
      - generic [ref=e23]:
        - paragraph [ref=e24]: Animations-Editor · alle 21 Mood-Animationen
        - generic [ref=e25]:
          - heading "scenario-d-project.moodlab" [level=1] [ref=e26]
          - generic [ref=e27]: loop
          - generic [ref=e28]: 2,417 s
          - generic [ref=e29]: 65 Keyframes
        - paragraph [ref=e30]: Alle Bearbeitungen laufen ueber @moodlab/animation-core (evaluateAt · EditOperation · AnimationHistory) — derselbe Kern wie im MCP-Server.
      - generic [ref=e31]:
        - complementary [ref=e32]:
          - region "Animationen" [ref=e33]:
            - heading "Animationen (21)" [level=3] [ref=e34]
            - generic [ref=e35]:
              - button "Fearbase 65 kf" [ref=e36] [cursor=pointer]:
                - generic [ref=e37]: Fearbase
                - generic [ref=e38]: 65 kf
              - button "glarefear1 47 kf" [ref=e39] [cursor=pointer]:
                - generic [ref=e40]: glarefear1
                - generic [ref=e41]: 47 kf
              - button "glarefear2 31 kf" [ref=e42] [cursor=pointer]:
                - generic [ref=e43]: glarefear2
                - generic [ref=e44]: 31 kf
              - button "Tensebase 42 kf" [ref=e45] [cursor=pointer]:
                - generic [ref=e46]: Tensebase
                - generic [ref=e47]: 42 kf
              - button "glaretense1 27 kf" [ref=e48] [cursor=pointer]:
                - generic [ref=e49]: glaretense1
                - generic [ref=e50]: 27 kf
              - button "glaretense2 27 kf" [ref=e51] [cursor=pointer]:
                - generic [ref=e52]: glaretense2
                - generic [ref=e53]: 27 kf
              - button "Happybase 45 kf" [ref=e54] [cursor=pointer]:
                - generic [ref=e55]: Happybase
                - generic [ref=e56]: 45 kf
              - button "glarehappy1 42 kf" [ref=e57] [cursor=pointer]:
                - generic [ref=e58]: glarehappy1
                - generic [ref=e59]: 42 kf
              - button "glarehappy2 23 kf" [ref=e60] [cursor=pointer]:
                - generic [ref=e61]: glarehappy2
                - generic [ref=e62]: 23 kf
              - button "Annoybase 45 kf" [ref=e63] [cursor=pointer]:
                - generic [ref=e64]: Annoybase
                - generic [ref=e65]: 45 kf
              - button "glareannoy1 27 kf" [ref=e66] [cursor=pointer]:
                - generic [ref=e67]: glareannoy1
                - generic [ref=e68]: 27 kf
              - button "glareannoy2 25 kf" [ref=e69] [cursor=pointer]:
                - generic [ref=e70]: glareannoy2
                - generic [ref=e71]: 25 kf
              - button "Exhaustbase 49 kf" [ref=e72] [cursor=pointer]:
                - generic [ref=e73]: Exhaustbase
                - generic [ref=e74]: 49 kf
              - button "glareexhaust1 19 kf" [ref=e75] [cursor=pointer]:
                - generic [ref=e76]: glareexhaust1
                - generic [ref=e77]: 19 kf
              - button "glareexhaust2 18 kf" [ref=e78] [cursor=pointer]:
                - generic [ref=e79]: glareexhaust2
                - generic [ref=e80]: 18 kf
              - button "Energybase 53 kf" [ref=e81] [cursor=pointer]:
                - generic [ref=e82]: Energybase
                - generic [ref=e83]: 53 kf
              - button "glareenergy1 29 kf" [ref=e84] [cursor=pointer]:
                - generic [ref=e85]: glareenergy1
                - generic [ref=e86]: 29 kf
              - button "glareenergy2 26 kf" [ref=e87] [cursor=pointer]:
                - generic [ref=e88]: glareenergy2
                - generic [ref=e89]: 26 kf
              - button "Madbase 6 kf" [ref=e90] [cursor=pointer]:
                - generic [ref=e91]: Madbase
                - generic [ref=e92]: 6 kf
              - button "glaremad1 40 kf" [ref=e93] [cursor=pointer]:
                - generic [ref=e94]: glaremad1
                - generic [ref=e95]: 40 kf
              - button "glaremad2 38 kf" [ref=e96] [cursor=pointer]:
                - generic [ref=e97]: glaremad2
                - generic [ref=e98]: 38 kf
            - generic [ref=e99]:
              - generic [ref=e100]:
                - generic [ref=e101]: Neue Animation
                - textbox "Neue Animation" [ref=e102]
              - generic [ref=e103]:
                - generic [ref=e104]:
                  - generic [ref=e105]: Dauer (s)
                  - spinbutton "Dauer (s)" [ref=e106]: "1"
                - generic [ref=e107]:
                  - generic [ref=e108]: Loop
                  - combobox "Loop" [ref=e109]:
                    - option "loop" [selected]
                    - option "once"
                    - option "hold"
              - button "Animation anlegen" [ref=e110] [cursor=pointer]
              - generic [ref=e114]:
                - button "Duplizieren" [ref=e115] [cursor=pointer]
                - button "Loeschen" [ref=e120] [cursor=pointer]
          - region "Wiedergabe" [ref=e124]:
            - heading "Wiedergabe" [level=3] [ref=e125]
            - generic [ref=e126]:
              - button "Play" [ref=e127] [cursor=pointer]
              - button "◀" [ref=e131] [cursor=pointer]
              - button "▶" [ref=e133] [cursor=pointer]
              - generic [ref=e135]:
                - generic [ref=e136]: Tempo
                - combobox "Tempo" [ref=e137]:
                  - option "0.25×"
                  - option "0.5×"
                  - option "1×" [selected]
                  - option "1.5×"
                  - option "2×"
            - generic [ref=e138]: 0,000 / 2,417 s
            - generic [ref=e140]:
              - generic [ref=e141]:
                - generic [ref=e142]: Dauer (s)
                - spinbutton "Dauer (s)" [ref=e143]: "2.41667"
              - generic [ref=e144]:
                - generic [ref=e145]: Loop-Modus
                - combobox "Loop-Modus" [ref=e146]:
                  - option "loop" [selected]
                  - option "once"
                  - option "hold"
          - region "Timeline-Einstellungen" [ref=e147]:
            - heading "Timeline" [level=3] [ref=e148]
            - generic [ref=e149]:
              - generic [ref=e150]:
                - generic [ref=e151]: Zoom (120 px/s)
                - slider "Timeline-Zoom" [ref=e152]: "120"
              - generic [ref=e153]:
                - button "Snapping an" [pressed] [ref=e154] [cursor=pointer]
                - generic [ref=e156]: Raster 0,042 s
              - button "Auto-Key aus" [ref=e158] [cursor=pointer]
              - generic [ref=e162]:
                - button "Undo" [disabled] [ref=e163]
                - button "Redo" [disabled] [ref=e168]
        - generic [ref=e173]:
          - region "Keyframe-Timeline" [ref=e174]:
            - heading "Timeline · Fearbase" [level=3] [ref=e175]
            - generic [ref=e178]:
              - generic [ref=e179]:
                - generic [ref=e180]: 0,000s
                - generic [ref=e185]: 1,000s
                - generic [ref=e190]: 2,000s
              - generic [ref=e193]:
                - generic [ref=e194]:
                  - generic "Body" [ref=e195]
                  - generic [ref=e196]:
                    - button "Body rotation bei 0,000 Sekunden" [ref=e197]
                    - button "Body position bei 0,000 Sekunden" [ref=e199]
                    - button "Body rotation bei 0,000 Sekunden" [ref=e201]
                    - button "Body position bei 0,583 Sekunden" [ref=e203]
                    - button "Body position bei 1,167 Sekunden" [ref=e205]
                    - button "Body position bei 1,750 Sekunden" [ref=e207]
                    - button "Body position bei 2,417 Sekunden" [ref=e209]
                - generic [ref=e211]:
                  - generic "BottomLeftLeg" [ref=e212]
                  - generic [ref=e213]:
                    - button "BottomLeftLeg rotation bei 0,000 Sekunden" [ref=e214]
                    - button "BottomLeftLeg rotation bei 2,417 Sekunden" [ref=e216]
                - generic [ref=e218]:
                  - generic "BottomRightLeg" [ref=e219]
                  - generic [ref=e220]:
                    - button "BottomRightLeg rotation bei 0,000 Sekunden" [ref=e221]
                    - button "BottomRightLeg rotation bei 2,417 Sekunden" [ref=e223]
                - generic [ref=e225]:
                  - generic "Head" [ref=e226]
                  - generic [ref=e227]:
                    - button "Head rotation bei 0,000 Sekunden" [ref=e228]
                    - button "Head rotation bei 0,750 Sekunden" [ref=e230]
                    - button "Head rotation bei 1,500 Sekunden" [ref=e232]
                    - button "Head rotation bei 2,417 Sekunden" [ref=e234]
                - generic [ref=e236]:
                  - generic "LeftArm" [ref=e237]
                  - generic [ref=e238]:
                    - button "LeftArm rotation bei 0,000 Sekunden" [ref=e239]
                    - button "LeftArm position bei 0,000 Sekunden" [ref=e241]
                    - button "LeftArm rotation bei 2,417 Sekunden" [ref=e243]
                - generic [ref=e245]:
                  - generic "LeftEar" [ref=e246]
                  - generic [ref=e247]:
                    - button "LeftEar rotation bei 0,000 Sekunden" [ref=e248]
                    - button "LeftEar rotation bei 0,500 Sekunden" [ref=e250]
                    - button "LeftEar rotation bei 1,000 Sekunden" [ref=e252]
                    - button "LeftEar rotation bei 1,500 Sekunden" [ref=e254]
                    - button "LeftEar rotation bei 2,417 Sekunden" [ref=e256]
                - generic [ref=e258]:
                  - generic "LeftEyelash" [ref=e259]
                  - generic [ref=e260]:
                    - button "LeftEyelash rotation bei 0,000 Sekunden" [ref=e261]
                    - button "LeftEyelash rotation bei 2,417 Sekunden" [ref=e263]
                - generic [ref=e265]:
                  - generic "LeftUnderlid" [ref=e266]
                  - generic [ref=e267]:
                    - button "LeftUnderlid position bei 0,000 Sekunden" [ref=e268]
                    - button "LeftUnderlid position bei 2,417 Sekunden" [ref=e270]
                - generic [ref=e272]:
                  - generic "LeftUnderlid2" [ref=e273]
                  - generic [ref=e274]:
                    - button "LeftUnderlid2 position bei 0,000 Sekunden" [ref=e275]
                    - button "LeftUnderlid2 position bei 2,417 Sekunden" [ref=e277]
                - generic [ref=e279]:
                  - generic "LEye" [ref=e280]
                  - generic [ref=e281]:
                    - button "LEye scale bei 0,000 Sekunden" [ref=e282]
                    - button "LEye scale bei 2,417 Sekunden" [ref=e284]
                - generic [ref=e286]:
                  - generic "REye" [ref=e287]
                  - generic [ref=e288]:
                    - button "REye scale bei 0,000 Sekunden" [ref=e289]
                    - button "REye scale bei 2,417 Sekunden" [ref=e291]
                - generic [ref=e293]:
                  - generic "RightArm" [ref=e294]
                  - generic [ref=e295]:
                    - button "RightArm rotation bei 0,000 Sekunden" [ref=e296]
                    - button "RightArm position bei 0,000 Sekunden" [ref=e298]
                    - button "RightArm rotation bei 2,417 Sekunden" [ref=e300]
                - generic [ref=e302]:
                  - generic "RightEar" [ref=e303]
                  - generic [ref=e304]:
                    - button "RightEar rotation bei 0,000 Sekunden" [ref=e305]
                    - button "RightEar rotation bei 0,417 Sekunden" [ref=e307]
                    - button "RightEar rotation bei 0,917 Sekunden" [ref=e309]
                    - button "RightEar rotation bei 1,417 Sekunden" [ref=e311]
                    - button "RightEar rotation bei 2,417 Sekunden" [ref=e313]
                - generic [ref=e315]:
                  - generic "RightEyelash" [ref=e316]
                  - generic [ref=e317]:
                    - button "RightEyelash rotation bei 0,000 Sekunden" [ref=e318]
                    - button "RightEyelash rotation bei 2,417 Sekunden" [ref=e320]
                - generic [ref=e322]:
                  - generic "RightUnderlid" [ref=e323]
                  - generic [ref=e324]:
                    - button "RightUnderlid position bei 0,000 Sekunden" [ref=e325]
                    - button "RightUnderlid position bei 2,417 Sekunden" [ref=e327]
                - generic [ref=e329]:
                  - generic "RightUnderlid2" [ref=e330]
                  - generic [ref=e331]:
                    - button "RightUnderlid2 position bei 0,000 Sekunden" [ref=e332]
                    - button "RightUnderlid2 position bei 2,417 Sekunden" [ref=e334]
                - generic [ref=e336]:
                  - generic "Tail" [ref=e337]
                  - generic [ref=e338]:
                    - button "Tail rotation bei 0,000 Sekunden" [ref=e339]
                    - button "Tail rotation bei 0,667 Sekunden" [ref=e341]
                    - button "Tail rotation bei 1,333 Sekunden" [ref=e343]
                    - button "Tail rotation bei 2,417 Sekunden" [ref=e345]
                - generic [ref=e347]:
                  - generic "Tail2" [ref=e348]
                  - generic [ref=e349]:
                    - button "Tail2 rotation bei 0,000 Sekunden" [ref=e350]
                    - button "Tail2 rotation bei 0,750 Sekunden" [ref=e352]
                    - button "Tail2 rotation bei 1,417 Sekunden" [ref=e354]
                    - button "Tail2 rotation bei 2,417 Sekunden" [ref=e356]
                - generic [ref=e358]:
                  - generic "Tail3" [ref=e359]
                  - generic [ref=e360]:
                    - button "Tail3 rotation bei 0,000 Sekunden" [ref=e361]
                    - button "Tail3 rotation bei 0,833 Sekunden" [ref=e363]
                    - button "Tail3 rotation bei 2,417 Sekunden" [ref=e365]
                - generic [ref=e367]:
                  - generic "Tail4" [ref=e368]
                  - generic [ref=e369]:
                    - button "Tail4 rotation bei 0,000 Sekunden" [ref=e370]
                    - button "Tail4 rotation bei 0,917 Sekunden" [ref=e372]
                    - button "Tail4 rotation bei 2,417 Sekunden" [ref=e374]
                - generic [ref=e376]:
                  - generic "TopLeftLeg" [ref=e377]
                  - generic [ref=e378]:
                    - button "TopLeftLeg rotation bei 0,000 Sekunden" [ref=e379]
                    - button "TopLeftLeg rotation bei 2,417 Sekunden" [ref=e381]
                - generic [ref=e383]:
                  - generic "TopRightLeg" [ref=e384]
                  - generic [ref=e385]:
                    - button "TopRightLeg rotation bei 0,000 Sekunden" [ref=e386]
                    - button "TopRightLeg rotation bei 2,417 Sekunden" [ref=e388]
                - generic [aria-hidden]:
                  - generic: 0,000s
            - generic [ref=e390]:
              - generic [ref=e391]: Rotation
              - generic [ref=e393]: Position
              - generic [ref=e395]: Scale
              - generic [ref=e397]: "22 animierte Bones · Doppelklick in die Spur: Keyframe am Playhead/Zeitpunkt · Ziehen verschiebt (mit Snapping)"
          - generic [ref=e398]:
            - region "Keyframe-Inspector" [ref=e399]:
              - heading "Inspector" [level=3] [ref=e400]
              - generic [ref=e401]:
                - generic [ref=e402]:
                  - generic [ref=e403]: Animationsname
                  - textbox "Animationsname" [ref=e404]: Fearbase
                  - generic [ref=e405]: Enter oder Feld verlassen speichert (Undo-faehig)
                - generic [ref=e406]:
                  - generic [ref=e407]:
                    - generic [ref=e408]: Bone (fuer neue Keyframes)
                    - combobox "Bone (fuer neue Keyframes)" [ref=e409]:
                      - option "Root" [selected]
                      - option "Nack"
                      - option "Head"
                      - option "bone3"
                      - option "Wet"
                      - option "LeftSpyglassPivot"
                      - option "RightSpyglassPivot"
                      - option "Eyes"
                      - option "REye"
                      - option "LEye"
                      - option "Eyelids"
                      - option "LeftEyelid"
                      - option "LeftEyelash"
                      - option "RightEyelid"
                      - option "RightEyelash"
                      - option "Haircrown"
                      - option "LeftBang"
                      - option "RightBang"
                      - option "CenterBang"
                      - option "front_hair"
                      - option "f_right_h"
                      - option "f_right_h2"
                      - option "f_right_h3"
                      - option "f_left_h"
                      - option "f_left_h2"
                      - option "f_left_h3"
                      - option "bone"
                      - option "l_h"
                      - option "r_h"
                      - option "bh1"
                      - option "LeftEar"
                      - option "Blingears"
                      - option "RightEar"
                      - option "Horny"
                      - option "LeftHorn"
                      - option "LeftHorn2"
                      - option "RightHorn"
                      - option "RightHorn2"
                      - option "Body"
                      - option "Chest"
                      - option "Breasts2"
                      - option "hysBoobLeft2"
                      - option "Left2"
                      - option "hysBoobRight2"
                      - option "Right2"
                      - option "Hips"
                      - option "Tail"
                      - option "Tail2"
                      - option "Tail3"
                      - option "Tail4"
                      - option "bone2"
                      - option "Torso"
                      - option "Umhangkörper"
                      - option "Vorn"
                      - option "Hinten"
                      - option "RightArm"
                      - option "RightItemPivot"
                      - option "L"
                      - option "Shiiiineyyyyy"
                      - option "LeftArm"
                      - option "Armbands"
                      - option "LeftItemPivot"
                      - option "R"
                      - option "RightLeg"
                      - option "TopRightLeg"
                      - option "BottomRightLeg"
                      - option "wetfeetr"
                      - option "LeftLeg"
                      - option "TopLeftLeg"
                      - option "BottomLeftLeg"
                      - option "Wetfeetl"
                      - option "ItemPipe"
                      - option "FallCrown"
                      - option "flowees"
                      - option "f1"
                      - option "f6"
                      - option "f7"
                      - option "f3"
                      - option "f5"
                      - option "f2"
                      - option "f4"
                      - option "hair"
                      - option "Hairpony"
                      - option "CenterBang2"
                      - option "front_hair2"
                      - option "bone4"
                      - option "l_h2"
                      - option "r_h2"
                      - option "bh2"
                      - option "Pony"
                      - option "h2"
                      - option "Leftcoat"
                      - option "LeftInnerArm"
                      - option "Bandl"
                      - option "Rightcoat"
                      - option "RightInnerArm"
                      - option "RightPIVOTARM"
                      - option "Bandr"
                      - option "corat"
                      - option "Coat"
                      - option "Flausch"
                      - option "hysBonebone5"
                      - option "RightUnderlid"
                      - option "LeftUnderlid"
                      - option "underlidnUpperlid"
                      - option "dogtags"
                      - option "tag1"
                      - option "tag1_2"
                      - option "tag2"
                      - option "tag2_2"
                      - option "HelmetPivot"
                      - option "HelmetItemPivot"
                      - option "LeftUnderlid2"
                      - option "RightUnderlid2"
                      - option "Right"
                      - option "Flausch4"
                      - option "bone10"
                      - option "Flausch1"
                      - option "Flausch2"
                      - option "Left"
                      - option "bone5"
                      - option "Flausch3"
                      - option "bone6"
                      - option "Flausch5"
                      - option "Flausch6"
                      - option "Apronbitsnbobs"
                      - option "Apron"
                      - option "vorn2"
                      - option "hinten2"
                      - option "Bitsnbobs"
                      - option "bone9"
                      - option "hairbangs"
                      - option "Bangs"
                      - option "bone7"
                      - option "grr"
                      - option "grr_1"
                      - option "healthbraidbraid6"
                      - option "grr_2"
                      - option "healthbraidbraid1"
                      - option "grr_3"
                      - option "healthbraidbraid2"
                      - option "grr_4"
                      - option "healthbraidbraid3"
                      - option "grr_5"
                      - option "healthbraidbraid4"
                      - option "grr_6"
                      - option "healthbraidbraid5"
                      - option "grr_7"
                      - option "bone8"
                      - option "Bangs_Start"
                      - option "grrrrr_1"
                      - option "grrrrr_2"
                      - option "grrrrr_3"
                      - option "grrrrr_4"
                      - option "grrrrr_5"
                      - option "grrrrr_6"
                      - option "Backhair"
                      - option "grrrr_1"
                      - option "grrr_1"
                      - option "grrr_2"
                      - option "grrr_3"
                      - option "grrrr_2"
                      - option "grrrr_3"
                      - option "grrrr_4"
                  - generic [ref=e410]:
                    - generic [ref=e411]: Kanal
                    - tablist [ref=e412]:
                      - tab "rotation" [selected] [ref=e413] [cursor=pointer]
                      - tab "position" [ref=e414] [cursor=pointer]
                      - tab "scale" [ref=e415] [cursor=pointer]
                - button "Keyframe bei 0,000 s" [ref=e417] [cursor=pointer]
                - paragraph [ref=e421]: Keine Auswahl — Keyframes in der Timeline anklicken (Shift/Strg+Klick fuer Mehrfachauswahl), oder mit Auto-Key beim Bearbeiten automatisch anlegen.
            - region "Live-Pose für Fearbase" [ref=e422]:
              - strong [ref=e423]: Live-Pose · t = 0,000 s · 22 Bones
              - generic [ref=e424]: Auswertung über @moodlab/animation-core (evaluateAt) — dieselbe Pose bekommt später der 3D-Viewport
              - generic [ref=e425]:
                - generic [ref=e426]: Body
                - generic [ref=e427]: rot (-8.00, 0.00, 0.00)
                - generic [ref=e428]: pos (0.00, -0.60, 0.30)
                - generic [ref=e429]: scale —
              - generic [ref=e430]:
                - generic [ref=e431]: BottomLeftLeg
                - generic [ref=e432]: rot (-9.00, 0.00, 0.00)
                - generic [ref=e433]: pos —
                - generic [ref=e434]: scale —
              - generic [ref=e435]:
                - generic [ref=e436]: BottomRightLeg
                - generic [ref=e437]: rot (-9.00, 0.00, 0.00)
                - generic [ref=e438]: pos —
                - generic [ref=e439]: scale —
              - generic [ref=e440]:
                - generic [ref=e441]: Head
                - generic [ref=e442]: rot (-9.00, 0.00, 3.00)
                - generic [ref=e443]: pos —
                - generic [ref=e444]: scale —
              - generic [ref=e445]:
                - generic [ref=e446]: LeftArm
                - generic [ref=e447]: rot (0.00, 0.00, 6.00)
                - generic [ref=e448]: pos (0.00, -0.50, 0.40)
                - generic [ref=e449]: scale —
              - generic [ref=e450]:
                - generic [ref=e451]: LeftEar
                - generic [ref=e452]: rot (18.00, 0.00, -2.00)
                - generic [ref=e453]: pos —
                - generic [ref=e454]: scale —
              - generic [ref=e455]:
                - generic [ref=e456]: LeftEyelash
                - generic [ref=e457]: rot (0.00, 0.00, -3.00)
                - generic [ref=e458]: pos —
                - generic [ref=e459]: scale —
              - generic [ref=e460]:
                - generic [ref=e461]: LeftUnderlid
                - generic [ref=e462]: rot —
                - generic [ref=e463]: pos (0.00, -0.15, 0.00)
                - generic [ref=e464]: scale —
              - generic [ref=e465]:
                - generic [ref=e466]: LeftUnderlid2
                - generic [ref=e467]: rot —
                - generic [ref=e468]: pos (0.00, 0.35, 0.00)
                - generic [ref=e469]: scale —
              - generic [ref=e470]:
                - generic [ref=e471]: LEye
                - generic [ref=e472]: rot —
                - generic [ref=e473]: pos —
                - generic [ref=e474]: scale (0.85, 0.90, 1.00)
              - generic [ref=e475]:
                - generic [ref=e476]: REye
                - generic [ref=e477]: rot —
                - generic [ref=e478]: pos —
                - generic [ref=e479]: scale (0.85, 0.90, 1.00)
              - generic [ref=e480]:
                - generic [ref=e481]: RightArm
                - generic [ref=e482]: rot (0.00, 0.00, -6.00)
                - generic [ref=e483]: pos (0.00, -0.50, 0.40)
                - generic [ref=e484]: scale —
              - generic [ref=e485]: … 10 weitere Bones
          - region "Status und Export" [ref=e486]:
            - generic [ref=e487]:
              - button "Animation exportieren" [ref=e488] [cursor=pointer]
              - button "Projekt exportieren (.moodlab.json)" [ref=e492] [cursor=pointer]
              - link "Zur Bibliothek" [ref=e496] [cursor=pointer]:
                - /url: /library
              - status
            - group [ref=e500]:
              - generic "Tastenkuerzel" [ref=e501] [cursor=pointer]
  - contentinfo [ref=e502]:
    - generic [ref=e503]: MoodLab 0.1.0 · Figura Animation Studio
    - generic [ref=e504]:
      - text: "Datenbasis:"
      - code [ref=e505]: packages/figura-format/data/source-model.json
      - text: — 21 Mood-Animationen, 724 Keyframes
    - link "Design-System" [ref=e506] [cursor=pointer]:
      - /url: /design
```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | import fs from 'node:fs';
  3  | import path from 'node:path';
  4  | import { ARTIFACTS, countKeyframes, readJson, saveDownload } from '../helpers';
  5  | 
  6  | /**
  7  |  * Szenario D — Persistenz (Mission 2, Abschnitt 13):
  8  |  * Projekt bearbeiten (Keyframe + Animation), Export als Projektdatei, Reload,
  9  |  * Wiederoeffnen, Modell+Animationen vergleichen.
  10 |  * D1 dokumentiert das REAL vorhandene Persistenzverhalten (Metadaten im
  11 |  * localStorage ueberstehen den Reload; die Projektdatei enthaelt die Edits).
  12 |  * D2 (= Vergleich von Modell+Animationen nach Wiederoeffnen) ist als
  13 |  * erwarteter Fehlschlag markiert: bekannte Produktluecke REV-002.
  14 |  */
  15 | test.describe('Szenario D — Persistenz', () => {
  16 |   test('D1 bearbeiten, exportieren, reload, wieder oeffnen — Persistenz der Projektdaten', async ({ page }) => {
  17 |     await page.goto('/');
  18 |     await page.getByRole('button', { name: 'Neues Projekt' }).click();
  19 |     await expect(page).toHaveURL(/\/editor\?project=/);
  20 |     const projectName = await page.getByRole('heading', { level: 1 }).textContent();
  21 |     expect(projectName?.length ?? 0).toBeGreaterThan(0);
  22 | 
  23 |     // Bearbeiten: Animation anlegen, aktivieren, Keyframe setzen, umbenennen
  24 |     await page.getByLabel('Neue Animation').fill('E2E-D Projekt');
  25 |     await page.getByRole('button', { name: 'Animation anlegen' }).click();
  26 |     await page.getByRole('button', { name: /E2E-D Projekt/ }).click();
  27 |     await page.getByRole('button', { name: /^Keyframe bei / }).click();
  28 |     await expect(page.locator('button.ml-etimeline__kf')).toHaveCount(1);
  29 |     await page.getByLabel('Animationsname').fill('E2E-D Gespeichert');
  30 |     await page.getByLabel('Animationsname').press('Enter');
  31 | 
  32 |     // Speichern = Projekt-Export (Datei enthaelt die Edits)
  33 |     const [download] = await Promise.all([
  34 |       page.waitForEvent('download'),
  35 |       page.getByRole('button', { name: 'Projekt exportieren (.moodlab.json)' }).click(),
  36 |     ]);
  37 |     const projPath = await saveDownload(download, 'scenario-d-project.moodlab.json');
  38 |     const proj = readJson(projPath);
  39 |     const edited = (proj.animations ?? []).find((a: any) => a.name === 'E2E-D Gespeichert');
  40 |     expect(edited, 'Export enthaelt die bearbeitete Animation').toBeTruthy();
  41 |     expect(countKeyframes(edited), 'Export enthaelt den neuen Keyframe').toBe(1);
  42 |     expect(fs.statSync(projPath).size).toBeGreaterThan(1000);
  43 | 
  44 |     // Reload -> Projektliste (localStorage) ueberlebt den Reload
  45 |     await page.goto('/');
  46 |     await expect(page.getByText(/1 Projekte lokal/)).toBeVisible();
  47 |     await expect(page.getByRole('heading', { name: /^Neues Projekt/ })).toBeVisible();
  48 | 
  49 |     // Wieder oeffnen: echte Projektdatei ueber den Projekt-File-Input
  50 |     await page.locator('input[type="file"]').nth(0).setInputFiles(projPath);
  51 |     await expect(page).toHaveURL(/\/editor\?project=/);
  52 |     // Titel kommt aus dem Projekt-Speicherstand: neue Projekte tragen den aus
  53 |     // dem Dateinamen abgeleiteten Namen (".json" wird entfernt, ".moodlab" bleibt)
  54 |     await expect(page.getByRole('heading', { level: 1 })).toContainText('scenario-d-project.moodlab');
  55 |   });
  56 | 
  57 |   test('D2 Vergleich Modell+Animationen nach Wiederoeffnen (Projektinhalt == Editor-Dokument)', async ({ page }) => {
  58 |     test.fail(
  59 |       true,
  60 |       'Bekannte Produktluecke REV-002: EditorPage.tsx baut das Dokument immer aus der statischen MOOD_LIBRARY ' +
  61 |         '(21 Katalog-Animationen) statt aus dem Inhalt der geoeffneten Projektdatei. Erwartet: genau die 1 ' +
  62 |         'Animation aus der Projektdatei. Real: 22 Katalog-Eintraege. Wird bewusst als erwarteter Fehlschlag gefuehrt.',
  63 |     );
  64 |     const projPath = path.join(ARTIFACTS, 'scenario-d-project.moodlab.json');
  65 |     const proj = readJson(projPath);
  66 |     await page.goto('/');
  67 |     await page.locator('input[type="file"]').nth(0).setInputFiles(projPath);
  68 |     await expect(page).toHaveURL(/\/editor\?project=/);
> 69 |     await expect(page.locator('section[aria-label="Animationen"] .ml-animlist__item')).toHaveCount(
     |                                                                                        ^ Error: expect(locator).toHaveCount(expected) failed
  70 |       (proj.animations ?? []).length,
  71 |     );
  72 |   });
  73 | });
  74 | 
```