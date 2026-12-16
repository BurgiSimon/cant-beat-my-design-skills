# Tine & Gall: the concept (private working document)

This is the concept as it came out of the design panel: one designer's full proposal, then two judges' verdicts with the
grafts and fixes they asked for. SPEC.md (next to this folder) is the build contract and wins wherever the two differ;
this file holds the creative detail (copy, recipes, timings) SPEC.md refers to. It mentions the two reference sites by
their study names: AQ (a portfolio with a simulated ink background) and REN (an editions site with burning transitions).

## name
Tine & Gall

## tagline
Colour floats. Paper remembers.

## premise
Tine & Gall is a fictional marbling house. It was founded in 1931 by Ismet Vey (1898-1979), an ebru apprentice from Üsküdar who came to work beside a bindery and stayed. The house hand-marbles paper for bookbinders, conservators, libraries, stationers and framers: endpapers, cover papers, marbled book edges and commissioned runs. Its whole method is one bath. Every night a tray of size is made from carrageen moss. Pigments mixed with a little ox gall are thrown onto it from a straw whisk, combed with brass rakes and pulled with a needle. Then a sheet of alumed paper is laid on the surface and lifted off. The sheet comes up carrying the pattern, mirrored, and no bath gives the same print twice.

The site is that bath. Marbling is one of the few crafts whose look is literally an algorithm: Jaffer and Lu's 'Mathematical Marbling' gives exact, area-preserving, invertible maps for an ink drop, a tine stroke, a wave and a vortex. So every image on the site is computed live from the same operations the marbler performs, and each step of the craft is also an interaction:
- Pouring the size is the loader.
- Throwing colour is the scroll: one viewport of scroll is one burst of drops. Scrolling back un-marbles exactly, because the maps are invertible.
- The pointer is the stylus.
- A click throws a drop.
- A comb passes as you scroll.
- Hovering a table row dips a book edge into the bath.
- Pigment soaks into the edges of the paper cards the text sits on.
- The hidden press-and-hold lays a sheet on the water. It turns the whole site into the printed, mirrored, dry specimen book, and hangs your own sheet on the drying line.

Why it is fresh:
- Nobody has put a live, exact marbling bath on the web.
- The imagery is all procedural: crisp nested veins, combed silk, colour floating on dark water, prints on laid paper. None of it needs a photograph or a painting.
- Its two finishes, wet (bath) and dry (print), give a hidden gesture a payoff that is true to the craft.
- It borrows no look from the references: no glossy black liquid, no oil-slick iridescence, no paintings. It is matte historic pigment on water and paper, in a rigid specimen-book frame.

Marbling won over Damascus steel, shibori indigo, washi watermarks, batik crackle, millefiori and raku. Its process maps one-to-one onto a fluid sim, a brush, a drop-shockwave, a wipe and a hold, and both references are about liquid and paper.

## objective
ORDER A BATH: commission a run of hand-marbled sheets, or marbled book edges. The run is based on a plate the visitor watched being made, or on the sheet they pulled themselves.

FINALE UI (section 'Order a bath'; the bath behind it shows the order live):

The form sits on a large paper card (cols 1-6) as numbered specimen-book fields:
1. Plate. Radio cards with live proof thumbnails, the same 320x240 captures that hang on the drying line: Pl. 0 Battal, I Suminagashi, II Stone, III Nonpareil, IV Lale, V Spanish wave, VI Peacock, plus 'Yours' if the visitor pulled a sheet (rendered from the frozen stylus field). Choosing a plate skims the bath (a linear skim front pushing a newsprint strip down the tray, 0.6 s) and re-throws that recipe, time-driven, in 2.4 s.
2. Pigments. Nine chips; pick 3-5. Order matters: the first pigment becomes the veins. Reorder with up/down buttons or drag (FLIP, 0.5 s expo.out). The bath recolours in 0.4 s (palette uniforms lerped).
3. Scale. Fine / Medium / Bold, a range with three stops. It multiplies drop radii and comb pitch by 0.75 / 1 / 1.35, and the bath re-throws.
4. Paper. Laid 90 g/m2 (EUR 18 a sheet), Wove 120 g/m2 (EUR 22), Cotton 180 g/m2 (EUR 29). A 'Preview the print' toggle switches the bath to the dry, mirrored finish on that paper's texture (laid lines on or off, fibre density).
5. Use. Endpapers, Covers, Book edges (priced per book block, EUR 12), Wrapping, Framing.
6. Quantity. Presets 6 / 12 / 24 / 50 plus a stepper; minimum 6.
7. You. Name, email (required), press or studio (optional), country (select), notes (280 characters), and the required checkbox 'Send me the proof and nothing else'.

On the right (cols 9-12, sticky) is a docket. It has a perforated top edge (CSS mask) and mono lines that re-scramble when a value changes:
- BATH NO. (a 4-digit hash of the choices)
- PLATE
- PIGMENTS, by number in order
- PAPER, USE, QTY
- TOTAL, as an integer counter
- PULL DAY: the first Thursday at least 10 days ahead, written 'Thursday 7 January 2027'
- The note 'Each sheet of a run is pulled from the same bath: a family, not copies.'

The submit button reads 'Pull the proof'. Validation uses native constraints plus custom mono messages in rubric red under each field (for example 'We need an address to send the proof to.'); focus moves to the first error.

SUCCESS STATE (no backend):
1. The button's position becomes the press point of a Pull. A radial wet front crosses the whole bath (0.55 s expo.out), then a lift (0.7 s) reveals the print.
2. A 960x720 dry, mirrored proof on the chosen paper is rendered and copied into a 2D canvas. It drops onto the drying line, which lengthens and swings to the middle of the viewport, held by a red pin.
3. A gall drop clears a circle of clean dark size behind the docket.
4. The docket gets a rubric 'PULLED' stamp: an SVG with an feTurbulence-roughened edge, scale 1.4 -> 1 and rotate -6deg in 0.35 s expo.out.
5. The copy reads: 'Pulled. Bath No. 1217 is booked for Thursday 7 January 2027. Your proof is a mirror image, as every print is; the run will look like its siblings, not its twin.'

Buttons after success:
- 'Download the proof' renders a 2048x1536 dry proof into an offscreen render target, reads the pixels, draws them to a canvas, and saves via toBlob as a PNG named tine-and-gall-bath-1217.png.
- 'Start another bath' re-wets the bath.

The order is saved in localStorage; on a later visit the header shows 'BATH 1217 BOOKED'. An aria-live region announces the confirmation. Without JavaScript the form posts with action='mailto:baths@tineandgall.example' method='post' enctype='text/plain'.

## material
THE BATH: one material used everywhere. Pigment floats on carrageen size, computed exactly, and is finished either WET (the bath, default) or DRY (the print). Three fields are composed in one display pass.

1. RECIPE FIELD (closed form, exact, scroll-driven)

Each plate is a recipe: an ordered list of up to 128 marbling operations.
- JS generates it with seeded functions: mulberry32, and Bridson Poisson-disc sampling per colour with spacing >= 1.6 r.
- It is generated for the current tray aspect (tray space: x 0..aspect, y 0..1 top to bottom).
- It is packed into one DataTexture, uOps: RGBA32F, 384 x 8; one row per recipe, 3 texels per op:
  - texel0 = (type, tStart, tDur, k). k is the pigment slot for drops, or the direction angle phi for tines.
  - texel1 = (x, y, size, lambda). size is the radius r or the strength alpha.
  - texel2 = (pitch, amp, freq, flags), or the end point B for a STROKE.

Op types (Jaffer & Lu, area-preserving maps):
- DROP: P' = C + (P-C)*sqrt(1 + r^2/|P-C|^2). The disc interior is pigment k.
- CLEAR: the same map, but the interior is clean size (a gall drop).
- TINE: P' = P + M*alpha*lambda/(d+lambda), with d = |(P-B).N|. One straight stylus pass.
- COMB: TINE where d is the distance to the nearest of periodic tines of pitch s. Flag 'alternate' flips the sign on every second tine (gelgit, back and forth). It has a moving tip: displacement is multiplied by smoothstep(tip+0.08, tip-0.08, along), with tip = mix(-0.2, len+0.2, a). Scrubbing therefore shows the rake mid-pass.
- WAVE: P' = P + M*A*sin(w*(P-O).N + phi).
- VORTEX: rotation by theta*exp(-|v|^2/sigma^2) around C.
- STROKE: a finite needle pull from A to B (capsule distance, moving tip), used for flowers.

Inverses: DROP, CLEAR, TINE, WAVE and VORTEX invert exactly, because d, |v| and P.N do not change under their own displacement. COMB-with-tip and STROKE use a first-order inverse, with the tip term evaluated at along - 0.5*shift.

Activation and time:
- a_i = clamp((T - tStart)/tDur, 0, 1).
- T is the plate's time: viewport-seconds of scroll, or seconds for the intro and the finale.
- Drop radius = r*(1-(1-a)^3). Tine, comb and wave strength = alpha*a.
- The result depends only on T, so scrolling back un-marbles exactly.

Evaluation walks the ops from newest to oldest, applying inverse maps. The first drop disc that contains the point wins:

  Hit evalRecipe(vec2 q, int s){ for(int i=uCount[s]-1;i>=0;--i){ vec4 A=texelFetch(uOps,ivec2(3*i,uRow[s]),0), B=texelFetch(uOps,ivec2(3*i+1,uRow[s]),0); float a=clamp((uT[s]-A.y)/A.z,0.,1.); if(a<=0.) continue; int t=int(A.x); if(t<=2){ float r=B.z*(1.-pow(1.-a,3.)); vec2 v=q-B.xy; float L2=dot(v,v); if(L2<r*r) return Hit(t==2?CLEAR:int(A.w), 1.-sqrt(L2)/r, uT[s]-A.y); q=B.xy+v*sqrt(1.-r*r/L2);} else if(t==3){...} } return Hit(uGround[s],1.,99.); }

The hit returns: idx, rho (depth into the drop, 0 at its rim), and age.

Cost and anti-aliasing:
- Early exit keeps it cheap: the newest drops cover most of the tray, so a typical pixel exits within 10-30 iterations. Only the thin veins of the first colour walk the whole list.
- Every fragment reads the same texels in the same order, so the texture cache always hits.
- Edge-adaptive 4x SSAA: when fwidth(float(idx)) > 0 in the 2x2 quad, take 3 more rotated-grid sub-samples and average the colours.
- Colour is never resampled, so veins stay razor-crisp at any DPR and after any amount of stirring.

2. STYLUS FIELD (ping-pong, persistent)

Storage: simA/simB, RGBA16F, at tray CSS-pixel resolution (max 1280 wide; 640 on phones).
- R,G = backward offset D in tray units: screen point p shows recipe point p + D(p).
- B = user paint label: 0 none, 1-9 house pigment, 255 clear size.
- A = rho_user: depth into a user drop, set when the drop is thrown and then carried with the fluid.
- RG are sampled with linear filtering; B and A with texelFetch.

Stepping follows AQ's discipline: a fixed 1/120 s step, at most 4 sub-steps per frame, and the pointer interpolated along the segment between frames. Each sub-step:
a) Growing user drops (4 slots; radius expo.out over 0.45 s) apply an incremental Jaffer drop, with r_inc^2 = r_now^2 - r_prev^2. Outside the drop, q = c + v*sqrt(1 - r_inc^2/|v|^2). Inside r_now: label = pigment, rho = r_now - |v|.
b) The stylus displaces material by delta(q) = (b-a)*depth*lambda/(dist+lambda)*(1 - smoothstep(0.6R, R, dist)), where dist is the distance to segment ab.
   - Hover: lambda 0.010, R 0.09, depth 0.55.
   - Pressed drag: lambda 0.016, R 0.14, depth 1.0.
   - |delta| is clamped to 0.03 per sub-step; moves under 0.5 px are ignored.
c) One fetch at q2 = q - delta(q): D' = D(q2) + (q2 - p); label and rho are read at q2.
d) Skim: behind a skim front, D = 0 and label = 0.

Nothing decays. What you stir stays stirred, as in a real bath, until one of these resets it: the plate is lifted (end of a chapter transition), the SKIM button, a gall ring, or a resize.

How user paint is drawn: coverage = clamp(rho_user/pixel, 0, 1) anti-aliases the drop edges, and the user drop is then shaded exactly like a recipe drop.

3. SURFACE (ripples)

rippleA/rippleB: RG16F at half the stylus-field resolution, solving the wave equation h' = (2h - h_prev + 0.18*laplacian(h))*0.986.

Sources:
- stylus wake: -0.015*speed*gaussian(6 px)
- each landing drop: a ring impulse of 0.08 at its radius, for 2 frames
- the Pull: 0.3 at the press point
- gall rings
- the lifting edge of a sheet

Ripples never move pigment (it floats on the surface). They bend the window reflection, refract the tray floor seen through clear size, and feed the meniscus glints. That is what makes the bath read as wet.

4. GENERATED SUPPORT TEXTURES (one-time GPU passes at load)
- fibreTex: R8 512^2. Line-integral convolution of white noise along an fbm angle field, giving paper fibres; mirrored repeat. Used for deckles, fronts, card paper and the loupe's emboss.
- noiseTex: RGBA8 256^2, tileable 4-octave fbm.
- blueNoise: 64^2, for dithering.

SHADING, WET FINISH (the bath):
- albedo = palette[idx], linear.
- albedo *= 1 - 0.22*exp(-rho/0.035): pigment pools at every drop's rim, the signature look of marbling.
- albedo *= 1 + 0.05*(hash(fragCoord/1.5) - 0.5): granulation.
- N = normalize(vec3(-gradH*7 + rimRidge, 1)).
- The north window: R = reflect(-Z, N); w = R.xy/(R.z+1)*1.6 + uWindow, where uWindow is pointer parallax of +-0.04 (Ren's gaze parallax). win = smoothstep(0.015, 0, sdBox(w, vec2(0.32, 0.22))), minus two mullions.
- col = albedo*(0.92 + 0.08*N.z) + windowTint*win*0.28.
- Fresh-drop meniscus: col += vec3(1, 0.97, 0.9)*2.6*exp(-rho/0.018)*(1 - age/0.35). This is above 1.0 on purpose so it blooms.
- Clear size: floor #0C1411, plus caustics (3 warped abs-sin layers at 0.07, tint #2E4A42), plus a 1 cm floor grid at 5 %. Both are refracted by N.xy*0.01.
- Output is HDR into a HalfFloat target. UnrealBloomPass: threshold 1.0, strength 0.55, radius 0.35, half resolution. Only meniscus rims, fresh drops and gall rings exceed 1. There is no iridescence anywhere.

SHADING, DRY FINISH (the print):
- Mirror: x -> aspect - x, because every print is the bath's mirror image.
- col = paper(#EFE7D4) * mix(1, albedo/paper, 0.94), with pigments lifted 6 % lighter (dried).
- Paper texture: laid lines every 1 mm at 3 %, chain lines every 25 mm at 5 %, fibres at 4 %, a 3 % raking emboss and 2 % low-frequency cockle.
- A deckle edge runs along the tray border. No bloom.
- uPulled, masked per pixel by the fronts, blends wet to dry.

CARDS: the shader paints the paper under every DOM card. The DOM card background is transparent when GL runs.
- Rects come from cached offsets as uSheets[6].
- Shape: rounded-rect SDF, plus a deckle of 3-4 px of fibre noise.
- A 6 px soft shadow falls on the bath; card paper is #F6F0E1 with fibres.
- Wicking: within depth w of the card edge, the bath colour sampled just outside the edge stains the paper by exp(-depth/w). w is 2-4 px with fibre jitter. On hover it deepens to 24 px along the bottom edge around the cursor (reach tweened, steered by the fibres). It persists, because paper does not un-absorb.

DISPLAY UNIFORMS: uRes, uDpr, uTray, uTime, uRecipe[2] (row, count, T, ground), uPal[2][5], uFront (lay, lift, phase, style), uPulled, uLay (charge, press), uGall[2], uSheets[6], uWick[6], uRows[8], uDip[8], uIsolate (pigment, centre, progress, hover), uLoupe (pos, r, on), uNight, uWindow, plus the stylus, ripple, fibre, noise and blue-noise samplers.

PIPELINE:
- three.js WebGLRenderer {antialias:false, alpha:false, powerPreference:'high-performance'}; RawShaderMaterial in GLSL3 on a fullscreen triangle with an orthographic camera.
- EffectComposer with HalfFloat targets: display, then UnrealBloomPass, then OutputPass.
- Per frame: stylus field (1-4 sub-steps), then ripples (1-2), then display, then bloom.
- Bath render scale: min(DPR, 1.5).

WHAT IT TRANSFORMS:
- AQ's ping-pong ink height field (self-advection, fbm angle field, linear decay, scroll wash) becomes a persistent deformation of an exact pattern. It keeps AQ's segment brush and 120 Hz sub-stepping, but nothing evaporates and nothing blurs.
- AQ's fake normal and cosine oil-slick become ripple normals reflecting a crisp north window over matte pigment.
- AQ's fibre image becomes procedurally generated paper fibres.
- Ren's noise threshold, its edge band pushed x8-40 and its threshold-1 bloom become the meniscus of every front and fresh drop.
- Ren's per-chapter scene render targets become two closed-form recipes evaluated in one pass.
- Ren's scroll-scrubbed Theatre tracks become op activations driven by T.

## art_direction
PALETTE (colour lives only in the bath; the UI is monochrome plus one rubric red)

Wet skin (default, 'the bench'):
- table/rim slate #111513, raised slate #1A201D
- chalk text #ECE6D6, chalk-dim #9A978C
- hairline rgba(236,230,214,.22)
- clear size / tray floor #0C1411, caustic tint #2E4A42
- window reflection tint #F4F1E8
- meniscus HDR (1.15, 1.10, 1.00) x 3.2

Print skin (after the Pull, 'the specimen book'):
- paper #EFE7D4, card paper #F6F0E1
- ink #221F1A, ink-dim #5E574B
- hairline rgba(34,31,26,.28)
- rubric (Turkey red) #A8322A, used only for plate numerals, pins, the stamp, focus rings and errors
- engraving paper #F2EDDF

House pigments (the only saturated colours; numbered like a colour card):
01 Bone #EEE6D2, 02 Rose madder #C24A5E, 03 Turkey red #A8322A, 04 Indigo #263A66, 05 Prussian #1E5272, 06 Verdigris #4E8F7A, 07 Yellow ochre #C99A3E, 08 Raw umber #6E5238, 09 Lamp black #1D1C1A.

Plate palettes:
- 0: Bone, Indigo, Ochre, Turkey red
- I: Indigo, Lamp black on clear size
- II: Bone ground, Prussian, Rose, Ochre
- III: Indigo ground, Bone, Turkey red, Ochre
- IV: Bone ground, Verdigris, Rose, Turkey red
- V: Prussian ground, Ochre, Bone
- VI: Lamp black ground, Verdigris, Ochre, Rose, Bone

FONTS (both OFL, on Fontsource)
- Bodoni Moda (@fontsource-variable/bodoni-moda; axes opsz 6-96 and wght 400-900, with italics) is the display and text face.
  - Chapter titles: opsz 96, wght 420, clamp(64px, 10.5vw, 196px), leading 0.86, tracking -0.025em, sentence case, set on the paper cards.
  - The wordmark 'Tine & Gall' uses the italic swash ampersand.
  - Italic for pattern names (Gelgit, Nonpareil, Lale) and for plate numerals in rubric ('Pl. III').
  - Body text: opsz 12, 18/27 px.
- Fragment Mono 400 (@fontsource/fragment-mono) is for all UI: specs, rulers, readouts, captions, the docket and the cursor helper. 10.5-12 px, uppercase, tracking +0.08em, tabular figures.
- Type is never faded. It is clipped, rolled, scrambled from comb marks, or 'combed straight'.

LAYOUT AND FRAME (the viewport is the bench)
- Header, 56 px:
  - Left: the wordmark, then 'MARBLERS · SINCE 1931' in mono.
  - Centre: the drying line, a hairline catenary 44vw wide between two small hooks. It carries 7 pins (I-VI and YOURS) and a riding % counter.
  - Right: SOUND, PULL (visible on touch and on keyboard focus) and a glassine 'Order a bath' CTA.
- Below the header, the tray: a full-bleed bath inside a 20 px slate rim (10 px on phones).
  - Top and left rulers on the rim: 1 cm ticks of a 70 x 50 cm tray, a long tick every 5 cm, labels every 10 cm in 9 px mono.
  - 12 px hairline crop marks at the four outer corners.
  - A 28 px bottom rim strip of live readouts: BATH 12 · AGE 14:02:11 (time since the bath was made at 23:40 last night) · SIZE 19.4 °C (drifting ±0.1) · DROPS 0213 · STYLUS 3.42 M · PL. II STONE.
  - A plate caption on a glassine label at bottom-left: pattern, pigments by number, gall %, comb pitch.
- Inside the tray:
  - A 12-column grid, 24 px gutters, 64 px margins.
  - Content lives on shader-painted paper cards ('sheets') 5 columns wide, alternating recto (cols 8-12) and verso (cols 1-5).
  - Cards are sticky for about 0.8 vh while the plate develops beside them.
  - At least 55 % of the tray is always open water.
- Glassine (frosted translucent bookbinding paper) for all UI over the bath:
  - backdrop-filter: blur(22px) saturate(.85)
  - background rgba(236,230,214,.10) wet / rgba(34,31,26,.06) print
  - 1 px hairline border

MOOD: a quiet working bench at dusk; exacting, wet, unhurried. A 19th-century specimen book with a live bath in its plate window. Rigid ruled type around one organic, living surface. Every move decelerates (expo family, 0.6-1.5 s); nothing bounces.

## intro
FIRST VISIT (about 6.2 s to interactive; a DOM loader over a canvas that already owns the background)

0.00 s. The page is slate #111513 (the CSS background matches the shader's rim). Centred, the mono label 'PREPARING THE SIZE' scrambles in from the comb charset '|¦‖≈~·' (0.8 s expo.out). The canvas draws the dry tray: dull zinc #0F1613 with its sharp 1 cm floor grid and no reflection.

0.00-1.60 s. The tray outline draws itself as the progress bar.
- It is an SVG rect hugging the tray (pathLength=1), drawn clockwise from the top-left corner.
- stroke-dashoffset 1 -> 0.2 with CustomEase 'M0,0 C0.12,0.22 0.7,0.98 1,1'.
- The % counter (mono, integer modifier) rides the drawing head via getPointAtLength, 0 -> 80.
- Crop marks pop (scale 0 -> 1, 0.6 s expo.out) as the head passes each corner.
- It holds at 80 % until fonts.ready, shader compile and the recipe textures are done.

1.60-2.20 s. The outline completes 80 -> 100 (0.6 s expo.inOut). Ruler ticks run along the top and left rims (scaleY 0 -> 1, 4 ms stagger, 0.5 s expo.out). The labels 0...70 / 0...50 scramble in.

2.20-3.20 s. POURING THE SIZE (the label rolls to it).
- A front() with theta = 1 - y + 0.08*fbm rises from the bottom of the tray to the top in 1.0 s power2.inOut.
- Its meniscus is pushed to 3.0, so it blooms as a travelling bright line.
- Behind it, the clean wet bath appears: the north-window reflection slides into place, the caustics start, the floor grid begins to wobble.
- A wide ripple impulse follows the front. Sound, if on: a low pour hiss.

3.20-4.90 s. THROWING COLOUR.
- The cover recipe's T is driven by the intro clock: 3.2 s -> T 0, 4.9 s -> T 1.7.
- Every drop grows as r*(1-(1-a)^3) over 0.35 s, flashes a fresh meniscus glint (HDR 2.6 -> 0 in 0.35 s) and launches a ripple ring.
- Bursts:
  - 3.20-3.65: Bone ground, 20 drops
  - 3.65-4.10: Indigo, 30 drops
  - 4.10-4.50: Ochre, 34 drops
  - 4.50-4.90: Turkey red, 26 drops, plus 20 Bone 'spirit' specks
- Each colour pushes the previous ones into veins. The visible peak is a shower of about 130 glints in 1.7 s, the site's equivalent of AQ's 400 ms colour burst.
- The Battal stone completes on the last drop. Plips are rate-limited to 24/s at random pitch.

4.90-5.70 s. The loader label clips away upward (yPercent -100 with clip inset, 0.8 s expo.out). The % counter flies (FLIP, 0.9 s expo.inOut) into the header and becomes the drying line's riding counter. The drying line draws from the left as a sagging hairline (0.9 s), and its seven pins drop in (scale 0 -> 1, 30 ms stagger).

5.00-5.60 s. The cover label is laid on the board.
- A dry front() crosses the label rect from its left edge (0.6 s expo.out).
- It leaves cream paper with a 1 px highlight edge, a 6 px soft shadow, and a hairline of stone colours wicked into its deckle.

5.30-6.20 s. DOM type.
- 'Tine & Gall' clip-rises (1.4 s expo.out, 0.08 stagger).
- The italic subtitle 'Marbled papers, pulled one at a time.' is combed straight.
- The plate list I-VI cascades in (75 ms stagger), its dotted leaders drawing to the roman numerals.
- The 'Order a bath' CTA scales X in from the right (1 s expo.inOut).
- The bottom readouts scramble in.

6.20 s. Lenis starts, the stylus goes live, and the cursor helper is armed (it appears after 1.4 s idle).

REPEAT VISIT in the same session (sessionStorage 'tg-bath'): the outline draws in 0.6 s, there is no pour, one 0.9 s sprinkle, type in 1.0 s; interactive at 2.4 s.

DEEP LINK (#plate-iii): no intro. The outline is already drawn, the plate is at its scroll T and the drying line is populated up to that plate.

PHONE: the same sequence in 4.2 s (pour 0.7 s, sprinkle 1.2 s, fewer drops).

REDUCED MOTION: see calm_and_mobile.

## transitions
PACING PLAN (desktop; 1 vh = one viewport = one authored second of a plate, Ren's rule)

| Section | Height | What scroll does |
|---|---|---|
| Cover | 1.6 vh | 0-0.35: list to drying-line staircase. The label leaves. The transition to I starts at 0.6. |
| I The bath | 2.2 vh | T 0-1.0 rings grow; 1.1-1.6 strokes bend them. Isolate available. |
| II Throwing colour | 2.4 vh | T 0-1.2 three bursts; 1.2-1.4 spirit drops. Click to throw. |
| III The comb | 2.6 vh | T 0.1-0.7 gelgit pass; 0.8-1.4 comb pass; 1.4-1.6 rest. |
| IV The hand | 2.2 vh | T 0.1-0.5 hatip; 0.6-1.5 tulips pulled. |
| V The pull | 2.6 vh | T 0-1.9 the scripted lay, ghost, lift, rinse, burnish, re-wet. |
| VI The edge | 2.4 vh | T 0-1.2 peacock; table dips on hover. |
| Order a bath | about 2.6 vh (content height) | No scrubbing. |
| Footer | 1.0 vh | Night 0 -> 1. |

Every boundary is a 1 vh transition:
- P = clamp((scrollY - (top_next - vh))/vh, 0, 1). It starts when the next section's top enters the bottom of the viewport.
- Every plate's ops finish by T = H - 1.1, so the outgoing plate is complete before it is pulled; during the transition it is frozen.
- The visible change sits in the middle 76 %: lay = smoothstep(0.08, 0.46, P), lift = smoothstep(0.54, 0.92, P). The first and last 8 % are still: a breath, then the pull.

Scroll feel: Lenis with Ren's input detection. The first 10 wheel events are timed: faster than 50 events/s (trackpad) gives duration 0.15 s; otherwise 0.85 s, expo-out. With a notched wheel a pull takes about 9 notches and can never snap.

Jumps: the drying-line pins scroll there with Lenis in 1.2 s expo.out under a programmatic flag. The plates in between are skipped; the bath cuts to the target plate behind a single 0.6 s time-driven lift.

ONE TRANSITION LANGUAGE: THE SHEET

Every change of state on the site is a sheet of paper meeting or leaving water. It is all one GLSL function, computed before any non-uniform branch:

  vec2 front(float theta, float p, float w){ float e = p*(1.+2.*w) - w - theta; float aa = fwidth(e)*1.5; return vec2(smoothstep(-aa, aa, e), exp(-pow(e/(w*.18), 2.))); }

It returns (mask, rim). Linear theta:

  theta = dot(uv, normalize(vec2(.88,.12)))*.86 + .06*(uv.y-.5)*(uv.y-.5) + .16*(fbm(uv*2.5 + uTime*.03) - .5) + .05*(fibre(uv*1.7) - .5)

The noise crawls slowly even while scroll is parked (Ren).

A plate change is LAY, then GHOST, then LIFT.

1. LAY (P 0.08-0.46). A wet front: the sheet is laid from the tray's left edge.
- Ahead of the front, the descending sheet's shadow: col *= 1 - 0.25*smoothstep(0.12, 0, -e).
- On the front, the meniscus: the rim band is pushed x3.2 into HDR so the bloom lights it as a cold white line, with 0.006 refraction of the bath along grad(theta). This is Ren's burning rim, made wet.
- Behind it, the wet back of the sheet: paperWet #D9D2BE mixed 50 % with the GHOST of the outgoing plate. The ghost is 4 samples jittered +-3 px along the local fibre direction (2 samples on tier <= 2), desaturated 40 %, and darkest just behind the front where the paper is wettest.
- This replaces Ren's 'etched' outgoing frame: instead of turning into a drawing, the old plate soaks through paper.

2. GHOST (P 0.46-0.54). The tray is covered. At P = 0.5:
- the DOM interactive section switches;
- the outgoing plate (recipe at final T plus the stylus field) is rendered dry and mirrored into a 320x240 render target, read back with readPixels (Y flipped), drawn into a 2D canvas and hung on its drying-line pin with a swing;
- the caption and readouts roll to the next plate;
- the next card is already rising in the DOM.

3. LIFT (P 0.54-0.92). A peel front with the same theta: the marbler lifts by the same edge.
- Behind it, the next bath. Its opening ops bloom as they are uncovered (T_next = -0.35*(1 - lift)), the equivalent of Ren's assets burning in.
- At the front, the CURL band (0.045 wide, u = -e/0.045): the underside of the lifting sheet, showing the outgoing print mirrored and foreshortened. Sample x_m = x_front + (1 - cos(u*pi/2))*0.12, dry-shaded, multiplied by 0.72 + 0.28*sin(u*pi) for cylinder light.
- The curl casts a soft shadow on the new bath (offset 0.03 toward the lower right, strength 0.35).
- When lift = 1: the stylus field and ripples are cleared, a ripple impulse runs along the left edge (the water settling) and the readouts recount.

THE SAME front() ALSO:
- pours the size (intro, theta = 1 - y)
- skims the bath (theta = y; a cream newsprint strip 0.03 wide with procedural mono 'text' dashes is drawn ahead of the front and pushes pigment by 0.02)
- lays the radial Pull (theta = |p - press|/maxCornerDist)
- isolates a pigment (radial from the swatch)
- dips a book edge (theta = |x - x0|/w*0.8 + (bottom - y)/h*0.4 + 0.08*fibre)
- clears with gall (radial, distance scaled by 1 - 0.06*(2*fibre - 1), like AQ's fibre-steered shockwave)
- lays the cover label and the finale proof

PRINT-MODE STYLE. After the Pull, every front uses the dry style: no meniscus and no bloom; a paper-edge highlight +0.12 and shadow -0.2; the wet back becomes a blank verso with 12 % show-through. It reads as turning a leaf.

DOM COUPLING (Ren-style exit coupling)
- Chapter cards only author their entrance.
- The caption, readouts and drying line change at P = 0.5.
- Chapter titles clip-rise when lift > 0.2.
- During a skin change, each label starts its colour roll when the shader front passes its x (delay = x/vw * front duration), so the DOM turns over in the sheet's wake.

## gesture
THE PULL. Press and hold on the water to lay a sheet; the whole site turns into the printed specimen book, and your sheet hangs with the others.

TRIGGER AND STATE MACHINE
The gesture listens to pointerdown (primary button) on the tray layer: anything that is not a card, link, button, input, label or [role=button].
- Release under 180 ms and under 6 px: CLICK, which throws a drop. Three clicks within 1.2 s and 24 px trigger the easter egg.
- Movement over 6 px before commit: DRAG, the pressed stylus (depth 1.0). The charge reverses.
- Still for 180 ms or more: CHARGE. A paused gsap tween (state.lay 0 -> 1, 1.0 s power2.inOut) plays.
- COMMIT when lay >= 0.72, about 0.62 s after the press.
- Release before commit: the tween reverses. The sheet is lifted away without touching the water.
- html.is-laying sets user-select:none.

CHARGE VISUALS (0 -> 0.62 s)
- The sheet's shadow descends onto the bath: col *= 1 - 0.42*lay*(1 - smoothstep(0, R, |p - press|)), with R = mix(1.6, 0.45, lay) tray heights. A huge soft shadow contracts toward the hand.
- Ripple damping goes 0.986 -> 0.95, so the water stills.
- The window reflection dims by 30 %.
- The DOM cursor ring closes from 64 px to 10 px, with a riding mono 'LAYING 0-100'.

COMMIT (t = 0)
- Ripple impulse of 0.3 at the press point.
- A radial wet front: theta = |p - press|/maxCornerDist + 0.05*fibre + 0.08*fbm, 0.55 s expo.out.
- Its meniscus is pushed x3.2 (blooms) with 0.006 refraction. Behind it, the wet back of the paper with the ghost of the pattern.
- Sound: a soft thump and a hiss.

LIFT (t = 0.55-1.25 s)
- A linear peel front runs from the tray edge farthest from the press point, 0.7 s power2.inOut.
- It carries the curl band showing the print and its cast shadow.
- Behind it: the tray is mirrored (x -> aspect - x) and shown in the dry finish, with laid paper, granulation and a deckle border. uPulled becomes 1 behind the front.

DOM, in the wake of the lift front
- html[data-skin='print']: slate -> paper #EFE7D4, chalk -> ink #221F1A, plus hairlines and the glassine tint. Done with CSS variables tweened over 0.7 s, each element starting when the front passes its x.
- Every mono label and drying-line pin rolls over (rotateX 0 -> -90 -> 0 with a text and colour swap, 0.6 s expo.out), as if turned.
- Sound: paper crackle.

CAPTURE (t = 1.3 s)
- The current composition (recipe at T, stylus field and user drops) is rendered dry and mirrored at 320x240, read back and hung on the 7th pin, 'YOURS', with a red pin and a swing.
- The stylus render target is copied into a 'yourPull' target, so the finale can offer 'Yours' and render it at proof size.

THE PAYOFF: the whole site becomes the specimen book
1. From here on, every plate is a proof. Scroll still develops each recipe, but dry and mirrored, as if leafing through dated proofs.
2. The pointer becomes a LOUPE: a 90 px circle at x2.5 magnification. Raking light from 25deg on the window side reveals fibres, laid lines, pigment granules and the relief of pooled drop rims. A hairline ring carries a riding '×2.5'.
3. Drops and stylus are gone: a dry sheet cannot be drawn on. A triple-click says so. Click-drag becomes BURNISHING (optional): an agate streak of satin sheen stored in an R8 burnish mask that persists.
4. Chapter transitions become leaf turns (dry fronts, no bloom).
5. The footer's night becomes a closed book: cream fading to raw umber, with chalk veins in ink.
6. Sound switches from water to paper.
7. The HOLD hint is retired for the rest of the visit.

RETURN
Hold again; the charge is the same. On commit you RE-WET:
- A radial wet front from the press point dissolves the print back into the bath: the mirror is undone behind the front, sheen and window return, colours deepen.
- The stylus field is cleared and the current plate re-blooms (T offset -0.4 -> 0 over 0.9 s).
- Your sheet stays on the line. The mode is not persisted across reloads.

DISCOVERY AND ACCESS
- After 1.4 s idle, the cursor helper cycles STIR, DROP, HOLD around the cursor.
- Pl. V spells it out.
- Touch: long-press, or the PULL pill in the header.
- Keyboard: a visually hidden 'Pull a sheet' button that appears on :focus-visible, and Space held on the focused tray region (tabindex=0, aria-label 'The bath').

## micro
HOVER GRAMMAR (borrowed from AQ)
Every hover is a paused linear timeline (ease 'none') with labels 'off' and 'on'. The handlers only call tl.tweenTo(label, {duration: 0.9, ease: 'expo.out'}), so any interruption reverses smoothly from the current state.

- Text links. Characters roll: SplitText chars, original to y -100 %, a clone rising from 100 %, stagger 0.025, 1 s. The underline (an inline 48-point SVG path) morphs from straight to a 'gelgit' sine (amplitude 1.5 px, wavelength 9 px), as if a tine dragged it, and relaxes straight on leave.
- 'Order a bath' CTA (glassine box). The fill dips: an SVG Indigo fill rises from the bottom with a sine meniscus edge (2 px amplitude, phase driven by the ticker). The label does a two-face rotateX roll (perspective 200 px, 0.6 s) to Bone-on-Indigo.
- Drying-line sheets. Hover swings the sheet (rotation keyframes 0, 5, -3, 1.5, 0deg in a linear 1.2 s timeline), rolls its numeral and shows a glassine tooltip 'Pl. II Stone · pulled 14:02 · 112 drops'. Click jumps to the chapter.
- Pigment swatches. The swatch ring scales 1 -> 1.35 and the bath outlines that pigment. Click isolates it.
- Plate rows. Shader edge dip, plus the title characters roll.
- Form. A selected plate card draws a 1 px rubric frame (dashoffset, 0.5 s). Pigment chips reorder with FLIP (0.5 s expo.out). The scale thumb is a drop that grows with the value.
- Focus. A 2 px rubric (print) or chalk (wet) outline, offset 3 px, never removed. Focus triggers the same timelines as hover.

TYPE MOTION (no text ever fades)
- Serif headlines CLIP-RISE: SplitText lines, clipPath inset(-50% 0 150% 0) -> inset(-50% 0 0 0), yPercent 110 -> 0, 1.4 s expo.out, 0.08 stagger. Played once (tweenTo) when the block is 25 % into view, not scrubbed; reset on leave-back.
- Italic pattern names are COMBED STRAIGHT: characters start offset at x = 14*sin(i*0.9) px with skewX 10deg, clipped from below, and relax to 0 in 1.2 s expo.out (stagger 0.012), as if a comb pulled the word straight.
- Mono labels SCRAMBLE from comb marks '|¦‖≈~·' over 0.6-0.9 s, with per-element speeds cycling [0.6, 0.4, 0.5, 0.3] so a line resolves unevenly. Use GSAP ScrambleTextPlugin (free since 3.13) or a 30-line custom version.
- Counters tick as integers. The bath age ticks every second, and its colon blinks every 0.49 s.

CURSOR
- Over the water the system cursor is hidden. A stylus needle follows it: SVG, a 1 px line 22 px long plus a 4 px tip ring, position lerp 0.35, rotating toward the direction of motion (angle lerp 0.15), tilting 8deg further while pressed.
- Over interactive elements the needle retracts (scaleY 0) into a 26 px hairline ring.
- A 6 px dot in the next drop's pigment sits in the ring.
- In print mode the cursor is the loupe.
- After 1.4 s idle, helper words (STIR, DROP, HOLD) scramble in 3 slots with offset rhythms. Any move hides them in 0.2 s; they are retired after the first Pull.

SOUND (Web Audio)
Off by default; 'SOUND' toggle in the header, remembered in sessionStorage. Master gain 0.5 through one DynamicsCompressor.
- Drop 'plip': sine 900 -> 280 Hz exponential over 70 ms, gain 0.18 (5 ms attack, 80 ms decay), plus a band-passed noise click (2 kHz, 8 ms). Pitch random ±3 semitones; at most 24 per second.
- Stylus: white noise through a 520 Hz bandpass (Q 0.8), gain = 0.05 x speed smoothed over 60 ms.
- Pour: pink noise with a lowpass sweeping 300 -> 1400 Hz over 1 s.
- Lay: a 250 ms thump (noise through a 180 Hz lowpass) plus a 120 ms 'shhh' (noise through a 3 kHz highpass).
- Peel: Poisson-spaced 1-3 ms impulses through a 3.2 kHz bandpass for 600 ms (crackle).
- Gall: sine glissando 1200 -> 300 Hz over 400 ms with 9 Hz tremolo.
- Pins: a 30 ms wooden 'tock' (sine at 1.2 kHz plus a 2.4 kHz partial).
- Print mode swaps water sounds for paper: a soft brush noise follows the loupe; no drips.

## easter_egg
THE MASTER'S HAND
Three quick clicks on the water (within 1.2 s and 24 px) throw three concentric user drops: the start of every ebru flower. The founder then finishes it.

A ghost needle enters from the tray edge along a curve (0.5 s expo.out): an SVG needle at 60 % chalk with a tiny mono tag 'I.V. 1931'. It replays an authored input script into the same stylus field:
- synthetic drops go through the field's drop slots;
- synthetic needle segments go through the pointer path at drag depth, with 120 Hz interpolation.
So the flower is genuinely marbled into your bath: you can stir it, and it prints, like anything else you made.

ESCALATION (cycles; the count is kept in sessionStorage)
1st, LALE (tulip), 2.6 s:
- two more nested drops (Bone, then Turkey red);
- a downward pull through the centre to 2.2 r, making the cup's point;
- two short upward-inward side pulls, making the petal tips;
- a Verdigris drop below, pulled down 0.15 (the stem);
- a second Verdigris drop pulled diagonally (a leaf).
A caption scrambles in beside it: 'LALE - AFTER I. VEY, 1931'.

2nd, KARANFIL (carnation), 3.0 s: one large Rose drop, 14 short inward pulls around its rim (serrated petals), a stem. Caption: 'KARANFIL - HE DID NOT USUALLY DO CARNATIONS.'

3rd, SÜMBÜL (hyacinth), 3.2 s: nine small drops climbing a curve, each pulled down slightly, a stem. Caption: 'SÜMBÜL - NOW HE IS SHOWING OFF.'

4th, THE GALL. The hand lets one drop of ox gall fall at the centre:
- A CLEAR drop races its radius past the far corner (1.4 s power3.out).
- Its front is fibrous (distance multiplied by 1 - 0.06*(2*fibre - 1)), with a meniscus ring that refracts (0.012) and blooms.
- Every colour on the bath, recipe and yours, is shoved outward into a hairline at the tray rim. The clean size, the floor grid and the caustics are left.
- Caption: 'ENOUGH. THE BATH NEEDS TO REST.'
- After 1.5 s the plate re-blooms (T -0.4 -> 0) and the cycle restarts.
This is AQ's fibrous shockwave and escalating running gag, made physically true: gall really does clear a bath.

CLUES AND EDGE CASES
- Pl. IV's card quotes him: 'Three drops in one place and the bath knows what you mean.'
- In print mode a triple-click scrambles 'YOU CAN'T DRAW ON A DRY SHEET.' next to the loupe.
- On touch it is a triple-tap.
- Under reduced motion the flower appears complete, instantly, with no ghost hand.

## calm_and_mobile
REDUCED MOTION (prefers-reduced-motion: reduce): a calm, still version.
- Intro: no pour and no sprinkle. The tray outline appears drawn, the cover plate is complete and the label text is in place. The only motion is a 0.4 s crossfade from slate.
- Scroll: Lenis is off (native scroll); scrollTo is immediate.
- Plates: recipes are not scrubbed; each plate shows its final T. A plate change is a single 400 ms opacity crossfade between the two recipes at P = 0.5. This is the only fade on the site. There are no fronts and no bloom.
- Removed: ripples, window wobble (the reflection is static), stylus deformation, the cursor helper, text scrambles and reveals (text is static), drying-line swings (sheets just appear), the egg's ghost hand, the 'Back to the first drop' rewind (it jumps).
- Kept, because the user triggers them and they appear instantly: a click drop appears at full size; isolate toggles; a row dip appears; the Pull switches print mode with a 300 ms crossfade; the loupe works as a static lens.
- Rendering on demand: the rAF loop sleeps when nothing changes and renders only on scroll, resize or input.

NO WEBGL / TIER 0
Detection: getContext('webgl2') fails, the shader fails to compile in a 3-frame test, or FPS stays under 24 at the lowest quality step for 2 s.
- html.no-gl. The tray gets a CSS marbling fallback: three layered repeating-radial-gradients (suminagashi rings in Indigo, Bone and Rose around three centres) on clear-size slate, with mix-blend-mode where supported.
- Cards get cream backgrounds and a CSS mask deckle (inline SVG data URI).
- The drying line shows numerals only. The Pull and the egg are disabled. The finale form works and shows a static docket and a typographic success state.

NO JAVASCRIPT
- Semantic HTML in reading order: header; the cover; six chapter articles, each with a figcaption describing its plate in words (for example 'Pl. II, Stone: indigo, rose and ochre drops pressing a bone-white ground into veins'); the plate table; the form; the footer.
- CSS default skin: print (cream and ink), since the wet skin needs the canvas, with the CSS ring fallback.
- The form posts via mailto. Anchor links reach the chapters.

PHONE (<= 720 px, coarse pointer)
Frame:
- Tray rim 10 px; only the top ruler (labels every 20 cm); crop marks kept.
- Readouts reduced to two alternating values (AGE / PL.).
- Header 48 px: wordmark, a compact drying line (7 dots that fill when pulled, plus the counter), the PULL pill, menu.
- Cards are full width minus 16 px and not sticky. Sections are content-height, and T is normalised so each recipe completes within its section.
Rendering:
- The tray is portrait; recipes are regenerated for its aspect with radii x0.7 and capped at 72 ops.
- Bath render scale min(DPR, 1.25); stylus field 640 px wide; ripples at quarter resolution.
- SSAA only on tier >= 2. Bloom off on tier <= 1; rims are then clamped to 1 and drawn as 1 px bright lines.
Input:
- Tap throws a drop.
- A horizontal drag on the water (|dx| > 1.4|dy| after 8 px) is the stylus, smoothed with 1 - exp(-9dt). Vertical movement is native scroll (touch-action: pan-y on the tray layer).
- Long-press for 450 ms, then a 0.6 s charge, is the Pull. Context menu, callout and selection are suppressed on the tray layer. The PULL pill toggles it too.
- In print mode the loupe appears under a held finger, offset 70 px upward so the finger does not cover it.
- Rows: tap to dip and expand details. Triple-tap triggers the egg.
Other:
- Intro 4.2 s.
- Resize or orientation change resets the stylus field and ripples (like AQ's wipe) and regenerates recipes, debounced 150 ms. Scroll maths use a viewport height that updates only when the width changes (Ren), so URL-bar resizes never re-time the plates.

## risks
1. COST OF EXACT RECIPES (up to 128 ops per pixel)
Keeping it feasible:
- Early exit: the newest drops cover most of the area.
- Ops cap per tier: 128 desktop, 72 phone.
- Bath render scale: 1.5 / 1.25 / 1.0 / 0.75.
- SSAA only on edge quads and tier >= 2.
- The next recipe is evaluated only where the lift mask is above 0; the ghost uses 2 samples on lower tiers.
- An FPS monitor (Ren's ladder: an exponential average below 45 fps steps quality down once per level): render scale first, then bloom off, then SSAA off.
- Escape hatch: when nothing has animated for 200 ms, bake idx, rho and age into an RGBA8 target and shade from it.

2. MAKING THE RECIPES BEAUTIFUL
Authoring is the real work. Build /lab.html first:
- lil-gui controls per op type;
- the seeded generators (mulberry32 + Bridson Poisson-disc), with seeds locked per plate;
- a thumbnail grid of all plates at 16:10 and 9:19.5;
- a T slider.
Tune pigment order, radii, comb pitch and lambda there before wiring scroll.

3. CRISP USER DROPS
The stylus field carries a label, so it must not be blurred:
- labels are read with texelFetch; edges are anti-aliased from the linear-sampled rho_user;
- remaining staircase at DPR 2 is hidden by the rim-pooling darkening;
- colour is never stored in the field, so it is never resampled;
- displacement is clamped to 0.03 per sub-step;
- the field resolution is never below CSS pixels.

4. FLOAT PRECISION
RGBA16F offsets are precise to about 0.2 px while |D| < 0.25. Use RGBA32F when EXT_color_buffer_float is available (most WebGL2 desktops).

5. DOM-GL SYNC (cards, rows, labels)
- Cache offsets on resize via ResizeObserver.
- Compute rects from the Lenis scroll value in the same gsap.ticker callback, before rendering.
- Read getBoundingClientRect only for the at most 2 sticky cards.
- Limits: 6 cards, 8 rows.

6. GESTURE AMBIGUITY (click / drag / hold / triple-click / long-press, plus text selection on cards)
- One pointer state-machine module with the explicit thresholds given in the gesture spec.
- Gestures only on the tray layer.
- user-select: none only while charging.

7. TRANSITION BOOKKEEPING
- Two recipes, the stylus field, fronts and the capture all run in one shader, using a DRY_CAPTURE #define for 320x240 thumbnails.
- readPixels runs once per chapter, so the stall is negligible.
- During programmatic glides, captures are skipped.

8. BLOOM
- Use HalfFloat targets.
- Clamp pigment shading to 0.98 so only rims exceed 1.
- Bloom off in print mode, inside isolate and on tier <= 1.

9. ACCESSIBILITY
- The canvas is aria-hidden; figcaptions describe the plates.
- The Pull is reachable via the focus-visible button.
- Contrast is checked in both skins; the glassine blur plus tint keeps labels at 4.5:1 or better.
- Every hover timeline also plays on focus.

10. SCOPE AND BUILD ORDER for a small team of agents
(1) lab page, recipe evaluator and wet finish;
(2) scroll T mapping, front() and the lay/ghost/lift transitions;
(3) stylus field, ripples and the gesture state machine;
(4) frame UI, card and row rect sync, drying line with thumbnails;
(5) dry finish, the Pull and the loupe;
(6) isolate, edge dip, gall and the egg (tulip first);
(7) finale form, docket and proof download;
(8) reduced motion, phone tiers, no-GL and no-JS fallbacks;
(9) audio last.

CUT LIST if time runs out, in order:
1. burnishing;
2. the print shown on the curl band (keep the shadow);
3. egg flowers 2 and 3 (keep the tulip and the gall);
4. audio;
5. the loupe's raking light (keep a plain magnifier);
6. the rinse in Pl. V.

The core identity survives all of these cuts: exact marbled plates scrubbed by scroll, the persistent stylus, the sheet fronts with meniscus bloom, the hidden Pull into the specimen book, and the order form with a pulled proof.

## sections
### Cover - Pl. 0 Battal (hero)
CONTENT: A full-bleed Battal stone (Bone, Indigo, Ochre, Turkey red) thrown during the intro. In the centre sits a pasted title label, like the paper label on a marbled book cover. It has a double hairline rule; 'Tine & Gall' in Bodoni Moda (opsz 96, about 9vw) with the italic swash ampersand; 'Marbled papers, pulled one at a time.' in italic; a contents list I The bath, II Throwing colour, III The comb, IV The hand, V The pull, VI The edge, with dotted leaders to roman numerals; small print 'Specimen book, 2027 edition · No. 9 Size Lane'. Bottom-left caption: 'PL. 0 - BATTAL · STONE · 01/04/07/03 · 130 DROPS'. A mono hint 'TOUCH THE WATER' and a scroll cue drawn as a single comb tine.
EFFECT: The label is a shader-painted paper card under the DOM text: fibre-noise deckle, 6 px shadow, a hairline of wicked stone colour along its edges. The pointer is the stylus at hover depth 0.55: the stone visibly drags and stays dragged. The north-window reflection slides with pointer parallax (+-0.04) and wobbles in the stylus wake. A click throws a user drop into the stylus field (pigments cycle 04, 07, 03, 01); the cursor ring shows the next colour. During the first 0.35 vh of scroll, the contents list flies up into the drying-line pins: FLIP to each pin, 20 ms stagger, 0.6 s cubic-bezier(.72,.16,.19,.96), forming a diagonal staircase mid-flight. The numerals land as pin tags and the label scrolls away. Recipe: ground Bone; Ochre 34 drops (r .045-.07); Indigo 30 (r .05-.08); Turkey red 26 (r .03-.05); Bone spirit 20 (r .012-.02). Its T is intro-driven to 1.7, then static.
INSPIRED: AQ's hero, one organic element inside a rigid typographic frame painted by a segment brush: here the brush edits an exact pattern, and the edit persists instead of evaporating. Ren's centred title box whose chapter list flies to a left rail as a staircase: here a book-cover label whose contents fly up to the drying line.

### I. The bath - Pl. I Suminagashi
CONTENT: How the bath is made: carrageen moss is boiled, strained and rested overnight until it holds a drop without swallowing it, and the paper is sponged with alum. The nine house pigments appear as swatches, each with number, name, spread factor and gall percentage (for example '04 INDIGO · SPREAD 1.00 · GALL 3 %'). The gall test is explained in four sentences: more gall, further spread; each later colour needs more.
EFFECT: Recipe: the ground is clear size (dark translucent water, caustics, the refracted floor grid). Three centres each receive 14 drops alternating Indigo / clear / Lamp black / clear (r 0.022), scrubbed over T 0-1.0 so the rings grow outward as you scroll. Over T 1.1-1.6, two long gentle STROKEs (alpha 0.06, lambda 0.05) and one WAVE (A 0.02) bend the rings into wood grain. Hovering a swatch draws a 1 px rubric outline, pulsing at 1.2 Hz, around every region of that pigment in the bath (pixels where idx equals the hovered pigment and a neighbouring sub-sample differs). Clicking it ISOLATES: a radial front opens from the swatch (0.8 s linear, read through smoothstep(0,1.5)) and closes in 0.5 s. Behind the front every other pigment becomes a copperplate engraving on #F2EDDF: ink boundary lines from the edge sub-samples, plus hatching whose density follows the pigment's darkness (spacing 1/140 of the tray, angle idx*37deg, cross-hatched above darkness 0.6). The chosen pigment stays wet and coloured. Bloom is off inside the reveal, and the caption rolls to that pigment's spec.
INSPIRED: Ren's Checkout click, where a noisy blot turns the painting into a Sobel line drawing on cream while the hat keeps its colour, plus the hat's hover outline. Here the 'object' is a pigment, and the drawing is an engraving computed from the exact pigment map instead of a Sobel filter.

### II. Throwing colour - Pl. II Battal (Turkish stone)
CONTENT: Colour goes on from a broom-straw whisk, flicked, not poured. The first colour thrown is the one you see least, because every later colour pushes it into veins. A small stacked diagram shows the throwing order. 'Click the water to throw a drop', with a live counter 'DROPS 0112 + 3 YOURS'.
EFFECT: The recipe is scrubbed by scroll: ground Bone; Prussian 36 drops at T 0-0.4; Rose 30 at T 0.4-0.8; Ochre 28 (the largest) at T 0.8-1.2; 18 small high-gall Bone 'spirit' drops at T 1.2-1.4 that open white eyes. Every drop grows with a fresh meniscus glint (HDR, blooms) and a ripple ring. Scrolling back shrinks the drops in exact reverse order, because the maps are invertible and the bath un-mixes perfectly. Faint hairline 'throw arcs' (SVG, dashoffset draw-on 0.4 s before each burst, then fading to 15 % opacity) show the whisk's flick for each colour. Clicks throw user drops into the stylus field (an incremental Jaffer drop over 0.45 s expo.out) that push the recipe and earlier drops outward, cycling through the plate's pigments.
INSPIRED: Ren's per-asset burn-in, where layers appear as noise islands with glowing rims scrubbed by scroll under a threshold-1 bloom: here the islands are drops and the burning rim is a fresh meniscus. AQ's intro flood becomes a sprinkle that floods the tray with colour.

### III. The comb - Pl. III Gelgit to Nonpareil
CONTENT: The tools: stylus, rake, comb. A spec table of rakes: pitch 6 / 9 / 12 / 24 mm, brass pins, 70 cm long. Gelgit (back and forth) and nonpareil explained. 'The rake decides the rhythm; the hand decides the weather.'
EFFECT: It starts from a stone already thrown at T < 0 (Indigo ground, Bone, Turkey red, Ochre). At T 0.1-0.7, one alternating COMB (gelgit) with horizontal motion, pitch 0.06, alpha 0.10, lambda 0.025; its tip sweeps across the tray with the scroll. At T 0.8-1.4, a fine COMB with vertical motion, pitch 0.011, alpha 0.035, lambda 0.004 (nonpareil). A hairline SVG rake (a bar plus N tine ticks at the true pitch) rides the comb tip exactly, on the same activation curve. 0.3 vh before each pass, its dashed stroke guides draw on (pathLength 1, dashoffset 1 -> 0) and then fade to 15 % over 4 s. The STYLUS readout adds the rake's travel. On combed silk the hover wake reads differently: it bends the comb lines.
INSPIRED: Ren's Da Vinci construction lines (SVG draw-on, then line-fade) become the marbler's comb geometry. Ren's scroll-as-timeline, one viewport per authored second with clips scrubbed rather than played, becomes one viewport per pass of the rake.

### IV. The hand - Pl. IV Hatip and Lale
CONTENT: The founder, Ismet Vey (fictional, 1898-1979): apprenticed in Üsküdar, came to the bindery in 1931, could finish a tulip in four strokes. Drop-in-drop ('hatip', the orator) and flowers drawn with a needle. His line in italic: 'Three drops in one place and the bath knows what you mean.' This is the easter egg's clue.
EFFECT: Ground Bone with a fine Verdigris stone thrown at T < 0. At T 0.1-0.5, three hatip sites, each with 4 nested drops growing in sequence (Rose r .06, Bone .045, Turkey red .03, Bone .012). At T 0.6-1.5, two tulips: 5 nested drops, then authored STROKE ops. A downward pull through the centre (alpha 0.09, lambda 0.01) makes the cup's point; two short upward side pulls make the petal tips; a Verdigris drop pulled down makes the stem and a diagonal pull makes a leaf. While you scrub, a ghost needle (SVG, 60 % chalk, tag 'I.V.') rides each STROKE tip, so you watch an absent hand at work. The triple-click easter egg is live here and anywhere on the water.
INSPIRED: AQ's brush painted along the segment between frames: here the segment is an authored, exact needle pull. AQ's escalating three-step folder gag becomes the master's escalating flowers.

### V. The pull - Pl. V Spanish wave
CONTENT: Laying the sheet from one edge so no air is trapped, lifting it by the same edge, rinsing off the size, hanging it overnight, burnishing it with agate. The mirror fact: 'What comes up is the bath, reversed.' One line in rubric: 'Hold anywhere on the water to pull your own.'
EFFECT: Plate: Prussian ground with an Ochre/Bone stone, then a WAVE (A 0.035, w = 2pi*6) and a fine horizontal COMB, giving Spanish moiré. Then the chapter performs a pull by itself, scrubbed by scroll. T 0-0.45: a radial wet lay from the centre of the tray. T 0.45-0.7: the ghost. T 0.7-1.1: the lift, after which the tray shows the dry mirrored proof (uPulled = 1 for this plate only). T 1.1-1.4: the rinse, a vertical flow front from the top, behind which colours brighten 5 % and thin streaks of size run down. T 1.4-1.7: the burnish, three diagonal satin bands sweeping the print (specular strip x0.35). T 1.7-1.9: re-wet. During T 1.1-1.7 a large copy of the sheet hangs at the middle of the drying line (a DOM 2D canvas filled from the capture), then shrinks into pin V.
INSPIRED: Ren's paper overlay that tears in with a fibrous edge aligned to the DOM cards and is torn away by the next crossfade. AQ's hold-to-switch mode is demonstrated here by the page itself, so visitors can discover it.

### VI. The edge - Pl. VI Peacock
CONTENT: Edge marbling: the book block is clamped and dipped edge-first, and the pattern is squeezed into a few millimetres. The specimen index table has one row per plate (Pl. 0-VI, plus YOURS if pulled): pattern name in italic, pigments by number, comb pitch, uses (endpapers, covers, edges), price from. Then who we make for: binders, conservators, libraries, stationers, framers.
EFFECT: Plate: Lamp black ground with a Verdigris/Ochre/Rose/Bone stone. Gelgit horizontal at T 0-0.3, gelgit vertical at T 0.3-0.6, a fine comb at T 0.6-0.9, then a WAVE tuned to the comb pitch at T 0.9-1.2, giving peacock eyes. Under each row's baseline, the shader draws a 14 px strip as the fore-edge of a book block (fine page lines every 2 px at 8 %). Hovering a row dips it: that row's plate is evaluated inside the strip with y compressed x3, revealed by front() with theta = |x-x0|/w*0.8 + (bottom-y)/h*0.4 + 0.08*fibre, growing sideways from the cursor and upward against fibre resistance. This is a 2-segment linear timeline (2.0 s: rise to full height, then spread to full width) played with tweenTo(expo.out), 70 % done at 0.6 s. Moving to another row re-targets from the current state. Edges stay marbled after you leave (paper does not un-absorb) and settle to 70 % saturation; the hovered row is at full. The general card wicking also deepens along each card's bottom edge under the cursor.
INSPIRED: AQ's ink colonising the hovered table row (a target rect, growth from the cursor's x with resistance, tweenTo expo.out, re-targeting between rows), transformed into dipping book edges.

### Order a bath (finale)
CONTENT: The configurator and form described in the objective: plate, pigments in order, scale, paper, use, quantity and contact on a paper card; a live docket with bath number, total and pull day; 'Pull the proof'.
EFFECT: The bath behind the form runs the configured recipe on a time-driven T. Changing the plate skims the bath (a linear skim front dragging a procedural newsprint strip that pushes pigment ahead of it by 0.02), then re-throws in 2.4 s. Palette changes lerp over 0.4 s. Scale rescales the radii and pitches and re-throws. 'Preview the print' blends uPulled to the dry finish on the chosen paper. Submitting performs a full Pull from the button's position (a radial lay, then a lift). The proof hangs mid-screen. A gall drop (CLEAR, fibrous meniscus ring that refracts and blooms) clears a stage of dark size behind the stamped docket.
INSPIRED: AQ's fibrous shockwave ring that refracts the page becomes the gall drop clearing space for the success slip. Ren's Checkout modal, which switched the chrome to the paper theme, becomes the 'Preview the print' toggle.

### Footer - The bath at night
CONTENT: 'The bath is skimmed at six and covered for the night.' Address No. 9 Size Lane; hours (we pull Tuesday to Friday, 9-17; visits by appointment on Saturdays); baths@tineandgall.example. A colophon: Bodoni Moda and Fragment Mono; 'every image on this site is computed from the same equations as the craft'. Legal small print. 'Back to the first drop'.
EFFECT: uNight is scrubbed over the last 0.8 vh. Pigments sink into slate and their boundaries survive as chalk lines (#D9D4C3 at 35 %). The north window dims and a single warm lamp reflection (circular, 2700 K tint) replaces it. The sheets on the drying line stay lit like specimens. 'Back to the first drop' runs Lenis scrollTo top in 1.8 s expo.inOut. Because scrubbing is exact and reversible, every plate visibly un-marbles in fast reverse as the page rewinds; during this programmatic glide the transitions use simplified fronts and skip captures. The rewind ends on the cover's stone.
INSPIRED: Ren's darken mode, where the painting sinks to black and chalk contours remain; AQ's 1.5 s back-to-top glide.

## VERDICT 1
winner: craft
GRAFTS: 1. Meniscus beads (from Noondark's Baily's beads): along every wet front and fresh drop rim, add sparse over-bright points where the north-window highlight catches the meniscus. Mask: rim band x smoothstep over the valleys of a noise texture sampled along the front, at x6-20 into the threshold-1 HalfFloat bloom. The lay front then glitters like REN's burning rim, and the effect is physically justified. In print mode, swap them for a dry 1 px paper-edge highlight.
2. One master uniform (from Noondark's obscuration): a single uWet, 1 for the bath and 0 for the print, drives the skin CSS variables, the front style, bloom gain, the sound bank (water or paper), the cursor (needle or loupe) and the stylus enable. The Pull, the Pl. V demo, 'Preview the print' and reduced motion all write only this value.
3. Per-plate lift dialects (from Ashstair's cooling dialects): keep the one front(), but give each chapter's peel edge its technique as an extra theta term. I: a clean straight edge. II: scalloped by drop arcs. III: comb-toothed at the rake pitch. IV: a tulip-point cusp. V: a sine wave edge. VI: peacock eyes. Finale: a straight skim. One language, six accents.
4. Browsing becomes the product (from Ashfold's op log): log every drop, pressed stroke, master's flower and Pull. In the finale, preselect a 'Your bath' plate chip once the log has 6 or more ops, rendered from the cover recipe plus the permanent stylus field, with a caption built from the log ('41 drops · 3.4 m of stylus · 1 tulip after I. Vey'). The footer repeats it: 'The bath you made today: ...', or 'You never touched the water. The size is patient.' Hash the log and date into the bath number.
5. Elastic hover, permanent press (AQ's decay, as Noondark kept it): write the hover wake into a separate RG16F elastic offset layer that relaxes with a half-life of about 0.8 s, plus ripples. Only pressed drags, clicks and the egg write the permanent field. Hovering stays alive and ephemeral like AQ's ink; deliberate marbling persists.
6. Async readback (from Ashfold's cursor readback): use PIXEL_PACK_BUFFER plus fenceSync for the 320x240 drying-line captures and the Pull capture, so hanging a sheet never stalls a frame.
7. Prediction line (from Ashstair's chamber table): the docket writes a sentence generated from the same recipe table, for example '04 Indigo will read as hairline veins under 07 Ochre stones; front sheets of a run differ by a drop or two.'
8. No-paint rects (from Noondark's uNoPaint): disable the stylus and drop throws under the form card and the docket, so filling in the order never stirs the bath.
9. Card lay (from Ashfold's hot-cut cards and REN's aligned overlay): each chapter card arrives through a mini lay front inside its own rect, tied to the DOM clip edge. The card is visibly laid on the water, dries, then wicks, and its title clip-rises in the front's wake.
FIXES: 1. Bake frozen plates. A plate that stops changing (the outgoing plate during a transition, the cover after the intro, the finale after a re-throw, every plate at rest on phones) is rendered once into a tray-resolution bake (idx, rho, age in RGBA16F). The ghost, curl band, thumbnails, dry print, loupe and isolate all sample the bake. Budget: at most one live 128-op evaluation per pixel per frame, plus edge-only SSAA.
2. Make scroll-back un-marbling truly exact. When an op's a is 0 or 1 its tip is off the tray, so the inverse is exact. Only for COMB-with-tip and STROKE ops in flight (0<a<1), run 2-3 fixed-point iterations. Add a round-trip error heatmap to /lab.html and reject any recipe with more than 0.25 px error. Teach the trick once in II with a mono hint ('SCROLL BACK TO UN-THROW').
3. Keep the bath breathing: a very slow curl drift in the elastic layer, ambient ripples and the window parallax, so the water is alive when idle; reset at lift. With hover elastic and press permanent, plates never turn to mush.
4. Bring the event back to the fronts: meniscus beads, a clearly bright full-width lay line, a fresh-drop glint shower in II as the loudest bloom on the site. Check every front in greyscale. Keep bloom off in print mode and inside isolate.
5. State the intensity arc and build to it. I is dark and quiet (clear size, two inks). II is the colour burst. III is rhythm (the rake). IV is intimate and slow (the ghost hand). V is the cinematic peak: a full-width lift with the curl band and cast shadow, the loudest sound, the big sheet swinging on the line. VI is the release (edges and the index). The finale is calm.
6. Keep the hold hidden. Pl. V prints only inside the tray: the chrome, cursor and sound stay wet, and the rubric instruction becomes a clue ('the sheet goes down from one edge, and the hands stay still'). The HOLD helper teaches the gesture; the site-wide flip, loupe and YOURS pin stay a discovery.
7. Legibility and fallbacks. DOM cards keep a cream CSS background until GL has rendered its first frame, and turn transparent only after that. Keep wicking stains out of a 24 px text inset. Check chalk-on-slate and ink-on-paper contrast for every frame label at 4.5:1.
8. Stylus robustness. Skip resampling where the displacement is 0, so labels never drift. Cap user drops per plate (about 48). Use RGBA32F for offsets when available. On resize, regenerate recipes and reset only the elastic layer, keeping the log so 'Your bath' survives.
9. Scope. Build in this order: lab and evaluator; wet finish; scroll T; front() with lay, ghost and lift on bakes; stylus (elastic plus permanent); the Pull and print mode; finale and proof; drying line; isolate; edge dip; the egg; fallbacks; audio. Cut first: burnishing, the newsprint's fake text, the loupe's raking light, hover-deepened wicking, the rinse, egg flowers 2-3.
10. Thin the frame on desktops under 1280 px: rulers without labels, one alternating readout, the caption label only on hover of the pin. The bath must keep at least 55 % open water.

- craft strongest: Exact, invertible Jaffer-Lu marbling maps evaluated per pixel, so scrolling throws colour and scrolling back un-marbles the bath exactly. I have not seen that scroll mechanic before, and the jury would remember it. The veins stay razor-crisp at any DPR because colour is never resampled. There is one material (the bath) and one transition language (a sheet meeting water: lay, ghost, lift), and the same front() pours the size, skims, pulls, isolates, dips book edges and clears with gall. The hidden hold is the Pull: it turns the whole site into the dry, mirrored specimen book, with a loupe cursor, leaf-turn fronts and your own sheet hung on the line. The payoff is true to the craft and as total as AQ's grey-to-black switch. The drying line collects a proof of every plate you passed, so the frame becomes a record of your visit. The master's-hand egg replays authored stylus input into your own bath and escalates to a gall drop that shoves every colour to the rim; that is AQ's fibrous shockwave and running gag made physically true. Every borrowed mechanic is transformed: REN's sketch reveal becomes a copperplate engraving of every pigment except the chosen one, AQ's row colonisation becomes book edges dipped in the bath, REN's paper overlay becomes a literal sheet with a curl band showing the print. The finale ends on a proof PNG of your bath. The palette (historic pigments on slate, then laid paper) shares nothing with either reference.
  weak: It drops much of what makes the references glow: no fire, no iridescence, bloom only on the meniscus. Transitions risk feeling polite next to REN's ignition. The bath is static between gestures. Nothing self-advects, so AQ's living, boiling surface is lost. Hover at depth 0.55 deforms plates permanently, so a mouse-heavy visitor turns every plate to mush and spoils the exact reversibility that is the concept's best trick. Transition cost is underestimated: the 4-tap ghost, the next recipe, the curl-band sample and edge SSAA are each a walk through up to 128 ops. The COMB-with-tip and STROKE inverses are first-order, so the 'exact' un-marbling may tear mid-pass. Six chapters share one structure (card plus plate develops) and no climax is stated. Pl. V spells out 'Hold anywhere on the water' and previews the print payoff, which weakens the hidden gesture. The frame is dense: rulers, readouts, caption label, drying line, cursor helper.

- place strongest: Scroll is the eclipse day, read on a piecewise clock, and one obscuration uniform drives light, colour, the self-eclipsing wordmark, the counters and night mode. Colour exists only at the edge of a shadow. The references are given new meaning as real phenomena: Baily's beads are REN's burning rim, the diamond ring is REN's hero ignition (x40 on a tiny radius, then a starry pupil), third contact is AQ's flood-and-drain intro, the flash spectrum is the RGB split, shadow bands are the glitch tear, isophotes are the fwidth etching, and Eddington's lens is the blacklight lens. The brush carries a pocket of night with stars inside and beaded rose rims. Totality lasts 420 vh (100 vh per minute), and one second is stretched over 1.6 screens before it. The hold gives a real-time 4:12 totality anywhere ('You stayed for all of it'). The pacing arc is strong: a pale breath, a held second, the long dark, a fast release, daylight for the decision. Corona from LIC fibres in polar coordinates and a mirror salt flat doubling it can be stunning.
  weak: The eclipse is a well-worn WebGL subject (corona shaders, eclipse microsites), so this is the least surprising world for a jury. Roughly half the scroll is pale, nearly colourless sky and Voronoi salt, which risks a generic procedural-terrain look. The hold's payoff (night and corona) is already given by chapter V, so the hidden gesture is less of a revelation than AQ's. Three skins (day, filter, night) plus the smoked sheet, isophote dim, pinhole crescents, umbra wall, shadow bands and lens add up to many modes. Mapping every reference trick to a phenomenon can read as a checklist. The umbra sim is AQ's sim almost verbatim, only recoloured.

- material strongest: Steel with memory: the reference map keeps every hot stroke and blow, and the visit forges your commission ('YOUR BILLET', replayed analytically from the op log, with a log caption and a billet code). Browsing becomes the product. The rule 'colour equals temperature' is enforced everywhere. The thermometer rail reads page progress in degrees, along a cooling curve. AQ's sim is transformed with real physics: a heat brush, slump off the hottest core, creep only while malleable, T^4 radiative cooling, the scroll as a belt grinder. Row hover is heat conducting along a bar, then running temper colours on leave. The intro turns AQ's crumpled-foil moment into mill-scale plates with glowing cracks that flake to reveal etched steel. In forge mode the pointer inverts and cools. The LODESTONE magnet loupe follows Curie-point physics.
  weak: Of the four, it sits closest to AQ's look: a dark glossy surface with a thin-film rainbow at the moment it dies. The physical explanation does not stop a jury seeing AQ's black ink relit. Closed-form Damascus risks reading as warped sine stripes. Fold at 208 and 416 lines is an aliasing trap. The stack is the heaviest: an MRT reference-map sim, 8 patterns, Voronoi scale, forking sparks, embers, flux beads, scribe mode, a drafting reveal, blade SDFs from a Worker distance transform, procedural wood and a LIC magnet lens. That slides toward effect salad, however physical each piece is. About 20 viewports of an almost black page with orange glow is a familiar forge mood.

- edition strongest: Every change is a firing, and each chapter has its own cooling dialect. In 'crackle', jade plates fall out of the fire one at a time while the crack network glows last and pings white-gold; it is a true showpiece. The damper hold is reduction: it re-colours every glaze truthfully, and the chapter called Celadon stays amber until you do it, so the gesture is earned by the content. The climbing-kiln rail shows the fire climbing the hill as you scroll. The pyrometric cones bend as the loader's progress. The kintsugi ring test changes crazing to gold site-wide and stamps the ticket.
  weak: Its architecture is REN almost one for one: scene RTs, burn crossfade, paper sheet, Sobel graphite, darken mode and staircase, with pots in place of paintings, so it reads as objects burning into objects. Six raymarched glaze recipes in two atmospheres make twelve art-directed looks, the riskiest scope here. Raymarched pots easily look like CG product renders. Add a heat sim, drip-finger sheets, DOM-aligned profile drawings, CPU SDF hit tests and the shelf scene, at about 23 viewports. The chapter template repeats six times.

## VERDICT 2
winner: craft (Tine & Gall)
GRAFTS: 1. Bring back the burning edge the user loves (from Noondark's Baily's beads and Ashfold's over-driven cores), without fire or iridescence:
- Make the meniscus of every lay front, fresh drop and gall ring glitter. Inside the rim band, threshold a tileable noise texture (bead = rim * smoothstep(.64, .72, noise(uv*7 + t*.02)) * spec(N, window)) and push those points to x8-x20.
- The cold white line then breaks into specular beads that the threshold-1 bloom turns into glints.
- At the moment of lift, push one bead to about x30 for 0.3 s at the corner where the sheet leaves the water.

2. Give the one sheet language per-plate dialects, like Ashstair's cooling dialects. Keep front() and lay/ghost/lift; vary only theta per boundary:
- into I: concentric suminagashi rings, theta = fract-free radial distance with 0.03 ring ripple;
- into II: drop islands, theta from the incoming recipe's own drop rho, so the new plate surfaces drop by drop;
- into III: comb teeth, theta + 0.04*tri(x / pitch), so the front advances as rake tines;
- into IV: a needle curve, a STROKE capsule distance;
- into V: a wave, theta + A sin(w y);
- into VI: a peacock comb plus wave.
That is one function with five-line variants, and every chapter gets a signature.

3. Keep an exact op log of user input (Ashfold's op log and 'Your billet'):
- Record user drops (c, r, pigment) and stylus segments as STROKE ops in a 64-entry CPU ring buffer, in addition to the field.
- 'Yours', the finale preview and the 2048x1536 proof replay the plate recipe plus the user ops as exact Jaffer maps. They stay razor-crisp at any size instead of upsampling a 1280-px label field.
- The docket can caption it the Ashfold way: 'Yours · 14 drops · 3.4 m of stylus · pulled 14:02'.

4. Borrow Noondark's discipline of one clock:
- A single store maps Lenis scroll to the plate T, P, uPulled and the readouts, and that same value drives the drying-line counter, the BATH/DROPS/STYLUS strip and the caption.
- Add Noondark's counter-zoom on the lift: the outgoing plate scales 0.97 about the front, the incoming one 1.03 to 1, for depth at almost no cost.

5. Take Noondark's chromosphere sliver on type: when a title clip-rises, a 1-2 px copy in the plate's first (vein) pigment leads the ink by 0.6vw, as if the word were wicking colour up from the bath. It ties the DOM to the material.

6. Take Ashfold's hot-wire CTA border as a wet border: a conic-gradient mask driven by @property --a sends a single bright meniscus glint once around the 1 px glassine border of 'Order a bath' and 'Pull the proof' on hover.

7. Take Ashstair's 'build the cheap path first' rule. The baked idx/rho/age shading path (the idle escape hatch) is the first renderer, so the site works end to end before the live recipe walk is tuned. It is also the reduced-motion and low-tier renderer.

8. Take Ashfold's analytic box filter for sub-pixel stripes. When local vein spacing drops under about 1.5 px (the nonpareil comb at pitch 0.011, the edge-dip strip compressed x3), blend toward the area-weighted pigment mean instead of aliasing.
FIXES: 1. Budget the recipe walk honestly.
- With area-preserving drops the mean walk is about N/2, not 10-30.
- Cap at 96 ops on desktop, 56 on phones and 40 on the low tier.
- Author recipes so the last bursts are few and large.
- Use a UBO or texelFetch with constant stride.
- Render the bath at 1.0x CSS on integrated GPUs (1.25 only when the FPS EMA allows).
- Bake idx/rho/age into an RGBA16F target whenever T, the stylus, the ripples' influence on colour, and the fronts are idle. Ripples only bend reflections, so shade from the bake while still.
- On day one, benchmark lab.html at 1440p on an Intel Iris Xe or M1 and on a mid Android and an A15.

2. Kill the ghost's 4x re-evaluation.
- The outgoing plate is frozen for the whole transition, so at P = 0.08 render it once (wet finish plus stylus) into a half-resolution RT.
- The ghost, the curl band (mirrored and foreshortened) and the 320x240 drying-line capture all sample that texture.
- During a transition only the incoming recipe is evaluated live, and only where the lift mask is above 0.

3. Replace rotated-grid SSAA with two-hit analytic AA.
- When the first hit's rho is under about 1.5*fwidth(rho), continue the walk once to get the colour underneath.
- Blend with coverage = clamp(rho / fwidth(rho), 0, 1).
- This is exact, cheaper and crisper than 4 sub-samples, and is skipped for interior pixels.

4. Make all GPU readbacks asynchronous (thumbnails, the proof, the captures).
- Use readPixels into a PIXEL_PACK_BUFFER with fenceSync, and copy into the 2D canvas one or two frames later.
- Never read back during a programmatic glide or while the user is scrolling fast.

5. Specify the wet finish so it never reads as flat matte.
- A soft second reflection lobe for the warm bench lamp.
- The pooled-rim darkening plus a 1 px rim highlight on the side facing the window.
- Granulation.
- Refraction of the tray floor through clear size.
- Bead glints on every meniscus (graft 1).
Check every plate in greyscale and keep at least 55 % open water.

6. Paper cards are painted in GL with a transparent DOM background. Add the html.gl-live class only after the first successful frame, so a lost context or a failed compile falls back to CSS cream cards with an SVG deckle mask instead of unreadable text.

7. Recipes must be deterministic per aspect.
- Regenerate only on width change (debounced), never on URL-bar height changes.
- Lock seeds per plate and per aspect bucket (16:10, 4:3, 9:19.5), so scrolling back un-marbles to the same picture.

8. Comb-with-tip and STROKE inverses: use two fixed-point iterations instead of one first-order step. Clamp alpha so the forward map stays monotone (no folding), otherwise veins tear during scrubbing.

9. Use a lean custom bloom: a 5-mip dual-filter at half resolution on HalfFloat targets. Bloom is off in print mode, inside the isolate, and on tier 1 or below, where rims are clamped to 1.0 and drawn as 1-px lines.

10. Tighten scope: build the core first and keep the rest as stretch.
- Core, in order:
  - the lab page and 7 recipes;
  - the wet finish;
  - scroll T;
  - lay, ghost and lift;
  - the stylus field (with the op log);
  - the frame and drying line;
  - the Pull and the print finish;
  - the finale form, docket and proof;
  - reduced-motion, no-GL, no-JS and phone versions.
- Stretch, in order:
  - the gall egg;
  - the tulip;
  - the edge dip;
  - the isolate engraving;
  - audio.
- Cut first: burnishing, the loupe's raking light, the Pl. V rinse, carnation and hyacinth, and the captures during the footer rewind.

11. Gesture timing on touch: a 450 ms long-press plus a 0.6 s charge is about 1.05 s. Show the charge ring from 200 ms so it does not feel dead. Suppress the iOS callout with -webkit-touch-callout: none and preventDefault on contextmenu on the tray layer only.

12. Accessibility: aria-live for proofs and the order; keyboard Space-hold on the focused tray; the visible 'Pull a sheet' button on focus. Check contrast in both skins: chalk #ECE6D6 on slate, and ink #221F1A on paper over the glassine tint. Every figcaption describes its plate in words.

- craft strongest: Its imagery is the algorithm itself. Jaffer and Lu's area-preserving drop, tine, comb, wave and vortex maps, evaluated newest-to-oldest per pixel, give razor-crisp veins at any DPR with no realism gap to cover. A rendered stone, gelgit, nonpareil or peacock plate is the real pattern, not an approximation of one.

Scroll-scrubbed plates un-marble exactly when you scroll back, because every map inverts. No other concept has a payoff like that, and it is Ren's scroll-as-timeline made literal.

One material (the bath) and one transition language (a sheet laid, ghosted and lifted with a curl band) are reused everywhere: the size pour, the skim, the radial Pull, the pigment isolate, the book-edge dip, the gall clear, the label lay and the proof. Ren's torn paper overlay turns into the actual craft act.

The hidden Pull is true to the craft. It flips the whole site wet to dry and mirrored into a specimen book, turns the cursor into a loupe and hangs your own sheet on the drying line. The drying line of 320x240 proofs works as a riding progress frame.

The smaller transplants are good too:
- AQ's row colonisation becomes edge marbling of a book block.
- AQ's fibrous shockwave becomes ox gall clearing the bath.
- Ren's Sobel sketch reveal becomes an engraving computed from the exact pigment map.
- The master's-hand egg replays authored input through the same stylus field, so the flower is really marbled into your bath.

The objective (order a run from a plate, download a pulled proof) comes straight out of the material. The cut list leaves the identity intact.
  weak: 1. Cost is underestimated. Every map preserves area, so each drop keeps its pi r^2 and hits are spread over the whole list: the average walk is about N/2 iterations, not 10-30. At 128 ops and 1.5 DPR on an integrated GPU, frame time is the main risk.
2. During LAY the ghost re-evaluates the outgoing recipe 4 more times per pixel, while the incoming recipe and edge SSAA also run. That is the worst frame on the site.
3. Ren's burning rim and bloom, which the user loves, shrink to a cold meniscus line. With iridescence banned, the wet finish can read as flat matte colour plus one window reflection.
4. User drops live as labels in a 1280-px field (nearest-sampled), so the 2048 'Yours' proof would be upsampled and staircased.
5. Synchronous readPixels at every chapter boundary stalls the GPU.
6. AQ's evaporating, self-advecting ink is dropped for a persistent field: it no longer breathes on its own.
7. The comb tip and STROKE ops only have first-order inverses.
8. Seven plates' recipes are a lot of art direction.

- place strongest: It maps the reference mechanics onto real eclipse phenomena more cleverly than any other concept:
- Ren's burning noise rim becomes Baily's beads cut by a tLimb lunar-mountain profile, then the x40 diamond ring with a threshold-1 bloom.
- AQ's flood-then-drain becomes third contact, used both as the intro and as the chapter V to VI transition.
- AQ's hold re-skin becomes totality anywhere, with a real-time 4:12 countdown.
- AQ's RGB split becomes a flash-spectrum recombination with H-alpha, He D3 and H-beta weights.
- AQ's glitch tear becomes shadow bands.
- Ren's sketch reveal becomes the solar-filter view with isophotes.
- Row colonisation becomes the path of totality running east three times faster.
- The hidden lens becomes Eddington's point-mass lens: three lines of GLSL, a lovely egg.

One uniform (obscuration = max(scroll, hold)) drives light, colour, the logo O's, the counters and night mode, and one limbFront() drives every appearance. Avoiding raymarching (a ray-plane salt crust and a 2D telephoto sun.frag) keeps it cheap. The corona from polar LIC fibres, the pinhole crescents and the beads will look spectacular.
  weak: 1. Most of the scroll is a pale, nearly colourless salt flat under a pale sky. Grazing-angle Voronoi on an infinite plane aliases badly and risks reading as a Shadertoy landscape demo. The stunning imagery is concentrated in chapters IV-V.
2. The cursor trail (a black pocket of night with a coloured rim on a pale page) is visually close to AQ's black ink with a rainbow rim on grey.
3. Two scene programs with eight shots, a filter mode, the sheet, isophotes, sim shading and dispersion all sit in one composite, so the uniform surface is large.
4. The 420vh sticky totality is long.
5. Event booking for a one-day fictional eclipse is a weaker objective than a craft commission.

- material strongest: Colour equals temperature, and every colour comes from physics: a blackbody heatLUT for hot steel, thin-film tempLUT for cooling steel. The thermometer rail reads page progress in °C, which is a superb rigid frame.

The reference-map displacement D is advected semi-Lagrangian, so deformation accumulates and the steel has memory. That pays off as 'Your billet' and the op-log replay in the configurator and footer: browsing becomes the product.

The Damascus pattern library is closed-form, with an analytic box-filtered nickel mask (no moire at 208-416 lines), an anisotropic Ward sheen that follows the pointer, and three layers of irregularity.

The transformations are tight:
- AQ's oil-slick rim becomes temper colours.
- Scroll wash becomes the grinder.
- Ren's threshold-1 rims become white-hot cores.
- Burn islands become the Draper isotherm.
- The darken mode becomes scribe lines.
- The sketch reveal becomes a drafting blot where the blade's edge stays steel.

The intro is excellent: welding heat, then mill-scale plates with glowing cracks, then flakes, then a temper-colour burst. Forge mode re-skins the whole site to orange with soot ink. Every chapter is the same shader with different uniforms, which saves a lot of work.
  weak: 1. The look sits close to AQ: a dark glossy surface with a thin-film rainbow on cooling edges.
2. The scope is very large: an 8-channel MRT sim with scale, film and etch; forking CPU sparks; blade SDFs from a Felzenszwalb distance transform in a Worker; procedural woods; a magnet loupe with LIC filings and a CPU coverage grid; op-log replay; a PNG export; a seven-row configurator.
3. Damascus can easily read as sine stripes, and it only reads as steel after heavy tuning.
4. Most of the site is near-black, and display cost triples for normals and doubles again during fronts.

- edition strongest: The best hidden gesture of the four. Closing the damper is a real kiln move, and it re-colours every glaze the way reduction really does: celadon goes from amber to jade, so the chapter name finally comes true, and copper goes from green to oxblood. redFront climbs each pot like smoke.

Kintsugi as the easter egg has a whole-site consequence: gold crazing everywhere, a MENDED ticket.

Per-chapter 'cooling dialects' of one fire transition (runs, pinholes, crackle plates, fur, pool, nucleate crystals, unbricking) give one language many voices.

The climbing-kiln rail turns Ren's staircase into the kiln's own stepped profile. Ghosts in the glow (fwidth silhouettes at the peak) hide the scene swap.
  weak: 1. The scope collapses: a shared raymarcher, seven pots, six bespoke glazes in two atmospheres (about 13 looks), a footer shelf, a preview cup, nine programs, two raymarched scenes per transition frame, a Sobel graphite sheet with projected SVG profiles aligned per frame, a kiln-plan viewBox zoom and a 23-viewport page.
2. Raymarched glossy ceramics risk looking like plasticky CG.
3. The phone default is a flat analytic lathe with no elevation, which is far less stunning.
4. AQ's living ink is reduced to a minor heat trail.
5. The 'Firing Book Nº 23 / Pl. / edition' framing leans on the Shopify Editions catalogue structure.
