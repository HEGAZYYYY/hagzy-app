# Hagzy (`حجزي`) — Pure-Vector Social Motion Graphics Ad Storyboard

- **Master Video:** `store_assets/promotional/hagzy_social_ad_eg_9x16.mp4`
- **Format:** `1080×1920` (`9:16` vertical), `60 fps` CFR, **`28.00 s`** (`1,680` frames), `H.264 High@4.2`, `yuv420p`, `AAC 256 kbps`, `48 kHz` stereo, `+faststart`
- **Visual Style:** 100% pure vector & typographic motion graphics (**zero photos, zero voiceover, zero emojis**) built directly on Hagzy's Warm Human Consumer Design System (`lib/theme/hagzy_theme.dart`: `#F7F5F0` Warm Alabaster, `#FFFFFF` panels, `#171614` Deep Espresso Ink, `#E8381C` Signal Vermilion, `#1D6F48` Success Emerald) and official brand lockup (`lib/widgets/hagzy_brand.dart`: free-standing Arena-Sundial symbol + clean Arabic **`حجزي`** without period + English **`Hagzy.`**)
- **Built-In Soundtrack:** Original `92 BPM` warm cinematic acoustic-ambient score (`Fmaj7 → Csus2/E → Dm9 → Bbmaj7`) using Karplus-Strong physical plucked-string waveguides, warm analog string/pad swells, smooth sustained sub-warmth, and soft felt-mallet heartbeat pulse (`-15 LUFS`, zero funk/claps/chimes)
- **Safe Zones:** Instagram Reels / TikTok / YouTube Shorts compliant (`y: 170..1490 px`, lower-half critical elements inside `x: 110..945 px`)

---

## 1. Calm 5-Scene Storyboard (`28.00 s`)

Every scene holds calmly for `4.8 – 6.2 s` so every Arabic headline is effortless to read while scrolling.

| Scene | Time Window | Duration | Surface | Focus & On-Screen Copy |
| :--- | :--- | :--- | :--- | :--- |
| **1 — The Core Problem** | `0.00 – 6.20 s` | `6.2 s` | Warm Charcoal `#151412` | **`عايز تحجز ملعب أو حلاقة النهاردة؟`** — Vector phone call ringing (with subtle ringback pulses) turning to **`المكالمة لم يُرد عليها · ٣ مكالمات فائتة`**, then chat thread (`"في معاد فاضي الساعة ٨؟"` → typing dots → **`"للأسف المعاد لسه محجوز من شوية"`** after 2h wait), closing with **`ليه الحجز لسه بالصعوبة دي؟`**. |
| **2 — Brand Reveal** | `6.20 – 11.20 s` | `5.0 s` | Warm Alabaster `#F7F5F0` | Smooth upward archival paper curtain wipe → free-standing interlocking **Arena-Sundial** path trace → **`حجزي`** / **`Hagzy.`** → **`كل المواعيد المتاحة قدامك لايف.`** / **`من غير مكالمة واحدة · ومن غير انتظار.`** |
| **3 — Live Slot Selection** | `11.20 – 17.00 s` | `5.8 s` | Warm Alabaster `#F7F5F0` | **`اختار مكانك ومعادك.. بضغطة واحدة.`** — 5 custom vector category tiles (**ملاعب · صالونات · ألعاب وهروب · مساحات عمل · جيم**) cycling smoothly into a clean, breathable live time-slot card locking **`٠٨:٠٠ م`** with tactile `HagzyTap` press feedback. |
| **4 — Simple Confirmation** | `17.00 – 21.80 s` | `4.8 s` | Warm Alabaster `#F7F5F0` | **`أكد حجزك في ثواني. وروح على معادك علطول.`** — Smooth `#1D6F48` checkmark seal + **`حجزك مؤكد وجاهز`** (`الليلة · ٠٨:٠٠ مساءً`, clean **`InstaPay`** & **`المحافظ الإلكترونية`** pills, instant in-app digital pass). |
| **5 — QR Download Finale** | `21.80 – 28.00 s` | `6.2 s` | Warm Alabaster `#F7F5F0` | Free-standing mark + horizontal **`حجزي | Hagzy.`** lockup → **`امسح الكود وحمّل حجزي الآن`** → large **`404×404 px` scannable QR card (`https://hagzy.shop`)** framed with Vermilion corner brackets + **`hagzy.shop · مجاناً`** pill + custom vector **App Store · Google Play · Web App** badges. |

---

## 2. Commands (Re-Render or Swap Soundtrack)

Run from `c:\Hagzy\hagzy_app`:

```powershell
# Swap in any external licensed song / Reels track in ~2 seconds (no video re-render)
node scripts/generate_egyptian_social_ad.mjs --music path\to\track.mp3

# Fast 16-keyframe visual QA preview sheet
node scripts/generate_egyptian_social_ad.mjs --preview

# Full 1,680-frame 60fps render with built-in 92 BPM warm cinematic score
node scripts/generate_egyptian_social_ad.mjs
```

---

## 3. Ready-to-Post Social Caption (Arabic)

> لسه بتتصل ومحدش بيرد، أو مستني رد على رسالة بالساعات وفي الآخر المعاد يروح؟
>
> مع **حجزي** كل المواعيد المتاحة قدامك لايف — ملاعب بادل وكورة، صالونات وحلاقة، ألعاب وإسكيب روم، مساحات عمل، وجيم.
>
> اختار معادك، أكد حجزك في ثواني بـ InstaPay أو المحافظ الإلكترونية، وروح على معادك علطول.
>
> امسح الكود في آخر الفيديو أو حمّله مجاناً من: **hagzy.shop**
>
> `#حجزي #Hagzy #مصر #بادل_مصر #كرة_خماسي #صالونات_مصر #اسكيب_روم #خروجات_مصر #Cairo #Egypt`
