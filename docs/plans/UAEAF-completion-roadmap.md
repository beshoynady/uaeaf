# UAEAF Completion Roadmap Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: `superpowers:executing-plans` (أو `superpowers:subagent-driven-development`) لتنفيذ مهام القسم 6 مهمة مهمة. الخطوات بصيغة checkbox (`- [ ]`).

**Goal:** إكمال منصة الاتحاد ونشرها؛ وأول مرحلة تفصيلية: صفحة «تعرّف على ألعاب القوى» كاملة (سيرفر + داشبورد + ويب سايت).

**Architecture:** كل وحدة جديدة تمشي على النمط القائم: موديول NestJS، نشر عبر `PublishingService` وقراءة عامة من اللقطة المنشورة، شاشة داشبورد عبر BFF، وصفحة Next.js تقرأ عبر `fetchPublic`.

**Tech Stack:** Next.js 16 · React 19 · NestJS · MongoDB/Mongoose · `@uaeaf/brand-ui` · `@uaeaf/content` · Jest (api) · Vitest (web/dashboard).

**Spec:** تصميمات `docs/design-specs/athletics/{png,html}` + القسم 2 من هذا الملف (لا يوجد spec مكتوب غيرهما).

---

## 0. أين وصلنا (2026-11-29)

**الكود:** `main` @ `4207cb8` (قبل إضافة هذا الملف).

**قرار المالك (2026-11-29):** موضوع المفاتيح المنشورة في الريبو خارج نطاق العمل ولا يُعاد طرحه؛ المالك سيحوّل الريبو إلى private.

**مكتمل (ويب + سيرفر + داشبورد):** الصفحة الرئيسية ومحرراتها، الأخبار (بمراجعة ونشر)، ألبومات الصور، الفيديوهات والبث، المواسم (قسم الفعاليات داخلها فاضي)، عن الاتحاد، كلمة الرئيس، الرؤية والرسالة، الخطة الاستراتيجية، اتصل بنا والرسائل، المستخدمين والأدوار وسياسات الموافقة.

**ناقص أو جزئي:**

| البند | الحالة |
|---|---|
| ألعاب القوى | `/athletics` «قيد التجهيز». API للتخصصات والفئات العمرية بدون قراءة عامة وبحقول ناقصة. لا مسابقات ولا داشبورد |
| الأندية | API + `/clubs/public` (اسم وslug وشعار فقط) + صفحة ويب فاضية. لا داشبورد |
| اللاعبين | API + قائمة ويب بأسماء تجريبية. لا صفحة تفصيلية ولا داشبورد |
| المدربين | API بدون قراءة عامة. لا داشبورد |
| الحكام | API + `/officials/public` + صفحة «قيد التجهيز». لا داشبورد |
| الفعاليات | لا شيء في الكود. الـspec والخطة جاهزين في `docs/design-specs/events/` |
| البطولات، النتائج، التصنيفات، الأرقام القياسية، المنتخبات | لا data models |
| استرجاع كلمة السر | الشاشة موجودة، الـendpoints والبريد غير موجودين |

**مشاكل معروفة:**
- 🔴 CI أحمر بالكامل (آخر أخضر على `main` 2026-09-16): lint في api/web/dashboard، type-check في dashboard (`TS2307` لـ`mongoose` من `../../api/src`)، اختبارين unit في api، 9/17 مجموعة e2e (أغلبها fixtures بالفعل القديم `Delete`)، وواحد في web.
- محتوى تجريبي ظاهر في الرابط: رعاة وشركاء، أعضاء مجلس ولجان، لاعبين، أرقام هاتف `+971 2 000 0000`، 8 سياسات hardcoded.
- مقال الخبر لا يفتح لمستخدم عنده نشر فقط.
- Swagger `/api/docs` مفتوح، `/health` لا يفحص قاعدة البيانات، لا trust-proxy للـrate limiter (غير مختبر)، لا backups ولا monitoring.
- PR #4 مفتوح وقابل للدمج. PR #2 متعارض وقديم.
- ملفات غير متتبعة لا تُرفع: `api/node`، `api/uaeaf-showcase.mjs`، `api/uaeaf-showcase-state.json`.

---

## 1. تعريف «مكتمل 100%»

**المتفق عليه:** الموقع العام بلا أي نص placeholder، **و** موظفو الاتحاد يقدروا يدخلوا ويعدّلوا البيانات من الداشبورد. على مراحل: (أ) موقع عام نظيف ← (ب) إدخال البيانات ← (ج) البيانات الرياضية الكبيرة.

- كل صفحة جديدة = 3 أجزاء تخلص معًا: سيرفر + داشبورد + ويب سايت، عربي وإنجليزي.
- التسليم المتفق عليه: **10 أيام عمل من 2026-11-29**.
- رابط `uaeaf-steel.vercel.app` للمالك فقط، لم يُعرض على أي عميل. قاعدة البيانات المربوطة به **تجريبية**؛ الرسمية تُبنى من الأول قبل الدومين الرسمي، وكل المحتوى يتراجع وقتها.

## 2. القرارات المتفق عليها في ألعاب القوى

1. لكل تخصص مفتاحين مستقلين: **«يظهر على الموقع»** و**«متاح حاليًا في أندية الدولة»**. لو التاني مقفول تظهر شارة «غير متاح حاليًا». الاتحاد يقرر يعرّف تخصص غير متاح أو لا، ويكتب المحتوى بأسلوبه.
2. قسم **«أقرب نادي»** يُبنى الآن، ويتربط بالأندية بعد شاشة الأندية والخريطة، ومقفول من الداشبورد لحد وقتها (لا قسم فاضي للزائر).
3. موقع النادي = **دبوس يتسحب** على خريطة (Leaflet + OpenStreetMap، مجاني بلا مفتاح) — مرحلة الأندية.
4. Claude يبحث المحتوى (عربي/إنجليزي) من مصادر عامة موثوقة ويدخله **من الداشبورد**، مع صور من مصادر مجانية. مؤقت. بلا صور مولدة بالذكاء الاصطناعي.
5. **النشر حسب سياسات الأدمن:** لو فيه سياسة موافقة للنوع يمر بالاعتماد؛ لو مفيش، الحفظ ثم النشر مباشرة بالصلاحية. لا توجد سياسة على أي جزء حاليًا. كل نوع جديد يتسجل في نظام النشر.
6. سنة التأسيس **1974** كما هي، وتتعدل من الداشبورد لاحقًا.
7. **صندوق الرقم القياسي يظهر الآن** بالرقمين: **العالمي** (World Athletics) و**الإماراتي** (أفضل مصدر متاح: Wikipedia «List of Emirati records in athletics»؛ لا مصدر رسمي موجود). **بدون** أي علامة «بانتظار التأكيد».
8. التصميم حسب الديزاين سيستم والهوية، مع **خطوط الهوية** (`BrandStreaks`) على الجنب أو طبقة خلفية شفافة. استخدم السكيلز.
9. موبايل `/athletics` (لا تصميم له) يُشتق من Design System Ch.5 مع ذكر المرجع، ويُعلَّم `PENDING FIGMA BACK-SYNC`.
10. الهيرو الأزرق في التصميم يُستبدل بهوية أسود/أخضر (سجل القرارات #7).
11. `/disciplines` القديمة تحوّل إلى `/athletics#disciplines`.

**قرارات المالك على تعارضات التصميم مع الخطة (2026-11-29، ملزمة للمرحلة 1):**
1. مفتاح ثانٍ «متاح في أندية الدولة» في dash-01/02.
2. شارة «غير متاح حاليًا» على chips الهيرو وبطاقة المستكشف.
3. حقول الرقم القياسي داخل فورم المسابقة. صندوق الموقع يعرض العالمي والإماراتي، رجال وسيدات، في كل المقاسات. يُحذف نص «لما نظام الأرقام القياسية يتبني» بما فيه مستكشف الصفحة الرئيسية للقسم.
4. صورة المشاركة = `seo.ogImageId` وحدها (لا `shareImageId`).
5. صفحة التخصص: `about` فوق المسابقات؛ صورة whatIs تحت نصها؛ حقل `foundingYear` في القسم 2 من dash-06.
6. أرشفة التخصص وحذف المسابقة إجراءان ثانويان داخل الفورم بنمط التأكيد الموجود.
7. عناوين الأقسام ثابتة في `messages`، وكل حقول المحتوى في الموديل تتعدل من اللوحة (شرط القبول المعدل في §3).
8. نصوص الموقع العام بالفصحى؛ نصوص اللوحة كما في التصميم.
9. روابط قسم `#clubs` تختفي مع القسم.
10. **رسمة المضمار في هيرو `/athletics` تبقى، بلون محايد من التوكنز بلا أحمر.** السند: ADR-0065 D1 R2 (لا لون للزخرفة) وADR-0098 D1 R3 (لون الهوية محدود، لا علامة حمراء منفردة).
    - **10أ. ألوان الـchips في `/athletics` (قرار المالك 2026-11-30، نفس سند البند 10 + تسجيل `/athletics` «neutral»):**
      - chips التنقل في الهيرو (ما هي، التخصصات والمسابقات، الفئات العمرية، ابدأ، أسئلة شائعة) كلها بأسلوب محايد واحد على أرضية الهيرو، بلا chip مميزة باللون. hover/focus/pressed من حالات المكوّن الموجود (`FilterChip` في brand-ui). «أقرب نادي» تختفي مع قسمها (البند 9) ولا تأخذ أي chip الأخضر مكانها.
      - chips المسابقات داخل التخصص: الأخضر للمختارة فقط، عبر حالة الاختيار الجاهزة في `FilterChip`، مع `aria-pressed` وتغيّر الإطار من محايد إلى مُصمت، فلا يُعرف الاختيار باللون وحده. والباقي محايد.
      - شارة «غير متاح حاليًا»: نمط شارة الحالة الموجود (pill الموسم بتوكنز `--surface-*`)، بلا لون جديد.
      - ممنوع أي قيمة لون جديدة؛ غياب التوكن المناسب ← إيقاف وسؤال المالك (CLAUDE.md §2).
11. عدد الأندية ورابط «الأندية» السريع مخفيان حتى المرحلة 2.
12. أيقونات التخصصات السبعة تُنقل من `Learn.dc.html`.

**قرارات المالك (2026-11-30، ملزمة للمرحلة 1):**

13. **chip المبدّل بين التخصصات** (`discipline-switcher.tsx`): التخصص الحالي بخلفية سوداء ونص أبيض كـ`chip-on` في `Discipline.dc.html` سطر 58، لا `--color-brand-primary`. الخلفية والنص من توكنز موجودة، و`aria-current="page"` يبقى كما هو. غياب التوكن المناسب ← إيقاف وسؤال المالك، ولا hex جديد. السند: CLAUDE.md §1 (التصميم المعتمد فوق كود قائم في صفحة أخرى) والبند 10أ (الأخضر للاختيار داخل الصفحة، لا للتنقل).
    - **المنفَّذ:** الخلفية `--color-brand-surface-ink-surface`، والنص `--color-brand-surface-ink-text`، والحد `--color-brand-surface-ink-border`. السند: ADR-0098 §8.4 (الأسود ثابت في كل الأوضاع ويقيس 1.05:1 على الصفحة الغامقة، فلا بد من حد). الحلقة الرمادية في الوضع الفاتح `PENDING FIGMA BACK-SYNC`.
    - **دين للمهمة T:** `pairings.json` يعرّف `ink-border` كحد على السطح الأسود، لا على خلفية الصفحة. يُقاس تباينه على خلفية الصفحة الفاتحة وعلى `#131210` (المطلوب 3:1 على الأقل). لو أقل في أي وضع ← إيقاف وسؤال المالك.
    - **القياس (المهمة T، 2026-11-30):** الحد مقابل الصفحة: فاتح `#FAFAF8` 4.48:1، غامق `#131210` 4.00:1، high-contrast `#FFFFFF` 1.00:1 (التوكن نفسه `#FFFFFF` هناك). في high-contrast حد الـchip هو التعبئة السوداء نفسها (19.68:1 مقابل الصفحة، WCAG 1.4.11)، والحلقة البيضاء داخلها 19.68:1. **قرار المالك:** يبقى كما هو بلا تغيير؛ أي كود خاص بوضع واحد يخالف CLAUDE.md §30 البند 3.
14. **روابط الهيدر والمنيو لأقسام أو صفحات غير موجودة في المرحلة 1:** الهيدر الحالي يبقى كما هو، ولا يُضاف رابط لصفحة غير موجودة. تُضاف هذه الروابط في المرحلة التي تبني صفحاتها. السند: CLAUDE.md §3 (الهيدر منطقة محمية)، ونفس قاعدة البندين 9 و11.
15. **تغييرات المهمة 6 عن التصميم مقبولة، وتُسجَّل كتغييرات عن التصميم:**
    - «مسافة» و«ارتفاع» في chip واحدة (يتسق مع افتراض P4: الفورم مصدر الإدخال بثلاثة قياسات).
    - التخصص في فورم المسابقة للقراءة فقط (المسابقة تبقى في تخصصها؛ للنقل تُضاف في الآخر وتُحذف من الأول).
    - كارت الاستخدام يعرض عداد المسابقات فقط.
16. **تغييرات المهمة 9 (dash-06) عن التصميم** — كلها `PENDING FIGMA BACK-SYNC`:
    - حقل «سنة التأسيس» وتلميحه في القسم 2 (البند 5).
    - أزرار تحريك بجانب مقابض السحب في «أقسام الصفحة» و«الأسئلة الشائعة»، لأن السحب بالمؤشر فقط والترتيب لازم يعمل بالكيبورد.
    - لوحة حالة النشر ولوحة النسخ في العمود الجانبي: نظام النشر يحتاجهما (§2 البند 5) والتصميم لا يرسمهما.
    - نصوص غير مرسومة: تلميح الخطوات الثلاث، وحالة «مفيش أسئلة لسه»، وحالة «الصفحة لسه ما اتحفظتش».
    - رابط «الأندية» السريع مخفي (البند 11).
    - «آخر تعديل» يعرض التاريخ بلا اسم المعدِّل: رد الـAPI لا يحمل الاسم.
    - مفتاح «أقرب نادي» في «أقسام الصفحة» معطّل وبجانبه السبب «متاح في المرحلة 2 مع الأندية» (قرار §2 رقم 2، وCLAUDE.md §31 البند 2). القفل في اتجاه واحد: لا يُفتح، لكن لو المسودة تُظهره يمكن إخفاؤه.

**قرارات المالك على مراجعة UI/UX للصفحتين (2026-12-01، ملزمة للمرحلة 1):**

17. ملاحظات المراجعة D1 إلى D4:
    - **D1، حجم عنوان `SectionHeading` في الكيت:** يتأجل للمرحلة 5، لأن التصليح يغيّر الرئيسية، وهي منطقة محمية (CLAUDE.md §3). التفاصيل في `phase-5-remaining-failures.md`. التصليح المحلي في صفحات ألعاب القوى (`SECTION_TITLE`، commit `4954e0e`) يُشال لما الكيت يتصلح.
    - **D2، عنوان قسم التخصصات:** يفضل «التخصصات والمسابقات» هو الـ h2، لأنه مطابق لرابط الهيرو اللي بيودّي عليه (CLAUDE.md §10، مطابقة الرابط لوجهته). «اختر تخصصًا واكتشف مسابقاته» يفضل وصفًا.
    - **D3، توسيط عنوان «ابدأ»:** يفضل في أول السطر. مفيش variant جديد للعنوان (CLAUDE.md §17).
    - **D4، سطر «تخصص من 7 تخصصات» في هيرو التخصص:** ما يتعملش دلوقتي. دين محتاج تأكيد الاتحاد على قايمة التخصصات النهائية.
    - **Impeccable:** ما تتحدّثش في المرحلة 1. التحديث في أول المرحلة 2.

**دين مسجَّل:**
- ADR-0125 ما زال نصه يقول إن غياب سياسة الاعتماد يمنع النشر، عكس `docs/design-specs/decision-log.md` #44 (بلا سياسة: النشر بصلاحية Publish وحدها، وبدونها 403) و#45 (`noPolicy` وحده يمر؛ `definitionMissing` و`definitionInactive` و`definitionForeignType` ترفض بـ409). الكود في `publishing.service.ts` مطابق للقرارين. تعديل ADR-0125 من عمل جلسة الصلاحيات (#48، PENDING)، ولا يُلمس في المرحلة 1.
- سطر «تخصص من N تخصصات» في هيرو التخصص (`Discipline.dc.html:93`) ما اتبناش (البند 17، D4). يتبني بعد ما الاتحاد يأكّد قايمة التخصصات النهائية، والعدد يتحسب من التخصصات الظاهرة، مش رقم ثابت.
- **جولة إقفال المرحلة 1 (2026-12-01)، قرارات المالك:**
  - ترتيب خطوات «ابدأ ممارسة اللعبة» اتصلّح من المحتوى زي `Learn.dc.html:158-160`، ومحرر الصفحة فيه تلميح عند الخطوة 1 (commit `190580e`).
  - ستة بنود على مستوى المنصة اتنقلت لـ`docs/plans/phase-5-remaining-failures.md` تحت «قرارات تصميم على مستوى المنصة»: `TEXT_TARGET`، ومعاينة نتيجة البحث في الوضع الداكن، وأزرار ADR-0068 D2.4 الباقية، والـbreadcrumbs، و«تواصل معنا» داخل الجملة، وترتيب العناوين في نماذج الداشبورد.
  - باقي من الجولة، خارج نطاق المرحلة 1: `favicon.ico` ناقص في الداشبورد (404)، وتحذير `key` في `AppShell` (الملف ما اتلمسش في الفرع).
  - تحذير hydration متقطع على `/athletics`: ظهر في 5 من 108 تحميلات في فحص الجولة، وما اتكررش في 12 تحميل مقصود. السبب لسه مش معروف (UNKNOWN)، ومحتاج إعادة إنتاج قبل أي تصليح.

**قرار المالك على طريقة التنفيذ (2026-11-29، المهام 2–11):** السرعة أولًا؛ لا TDD ولا اختبارات أثناء المهام. الفحص الوحيد أثناء المهمة `tsc --noEmit`. كل الاختبارات المذكورة في المهام 2–10 تُكتب وتُشغل في مهمة واحدة **T** قبل المهمة 11. الـLead ينفذ `git add`/`git commit`/`git push origin phase-1-athletics` بعد كل مهمة (إذن صريح يعلّق CLAUDE.md §33 لهذه الأوامر فقط)، والرسالة بلا `Co-Authored-By`. P3: نكمل بدون دمج PR #4.

**اختيارات تنفيذية من كاتب الخطة (راجعها):**
- المسابقات **مضمّنة داخل التخصص** (subdocuments بـ`_id` ثابت): وحدة نشر واحدة لكل تخصص، والنتائج لاحقًا تشير لـ`{disciplineId, competitionId}`.
- الفئات العمرية: نوع جديد `ageCategorySets` (وثيقة لكل موسم). collection `ageCategories` القديمة تبقى كما هي لأن `clubTeams` وتاريخ المنتخبات يشيرون لها (دَين موثق، يُحسم في مرحلة الأندية).
- المسابقة تشير للفئة الأصغر بـ**الرمز** (`U16`) لا بالـid، حتى لا تنكسر مع كل موسم.
- مفاتيح الظهور والتوفر والترتيب تشغيلية: تسري فورًا بصلاحية `Publish` بلا مراجعة (نفس نمط `isActive`، ADR-0102).
- مصدر ورخصة كل صورة تُسجل في `docs/content/athletics-sources.md` (لا حقل لها في `MediaAsset`).

---

## 3. المراحل

الحجم: S ≈ نصف يوم · M ≈ 1–2 يوم · L ≈ 3 أيام. التقدير مضغوط: المجموع يملأ العشرة أيام بلا هامش.

### المرحلة 1 — تعرّف على ألعاب القوى (L، أيام 1–3) — مفصلة في القسم 6
- **الحالة: اتقفلت 2026-12-01.** آخر commit تنفيذ: `190580e` على `phase-1-athletics`. الدين المتبقي في «دين مسجَّل» فوق وفي `phase-5-remaining-failures.md`.
- **الهدف:** `/athletics` و`/athletics/disciplines/{slug}` بمحتوى كامل، وثلاث شاشات داشبورد.
- **الصفحات/الموديولات:** `ageCategorySets`، `disciplines` (توسيع)، `athleticsPage`.
- **التصميم المعتمد:** `docs/design-specs/athletics/png` (site-01..03، dash-01..04b، dash-06).
- **من الاتحاد:** لا شيء الآن (محتوى مؤقت). لاحقًا: النصوص الرسمية، التخصصات المتاحة، لائحة الفئات، الأرقام القياسية الإماراتية.
- **السكيلز:** `superpowers:executing-plans`، `superpowers:test-driven-development`، `nestjs-best-practices`، `vercel:react-best-practices`، `frontend-design`، `ui-ux-pro-max`، `wcag-audit-patterns`، `nextjs-seo`، `superpowers:verification-before-completion`.
- **القبول:**
  - الصفحتين على 1440/768/390 بالعربي والإنجليزي والـdark mode بلا قص ولا overflow.
  - كل حقول المحتوى في الموديل (نصوص وصور) تتعدل من الداشبورد وتظهر على الموقع خلال 60 ثانية من النشر، وعناوين الأقسام ثابتة في `messages` (قرار المالك 2026-11-29).
  - المسودة لا تظهر للزائر؛ ومع سياسة موافقة لا ينشر شيء قبل الاعتماد.
  - تخصص «غير متاح» يظهر بشارته، والمخفي لا يظهر ولا يفتح رابطه.
  - الحاسبة تتبع فئات الموسم الحالي المنشورة؛ ولو مفيش، القسم يختفي.
  - لا نص placeholder ولا `[..]` في الصفحتين.

### المرحلة 2 — الأندية (M، يوم 4)
- **الهدف:** إدارة الأندية، صفحة عامة، وتشغيل «أقرب نادي».
- **الموديولات:** `clubs`، `venues`، `countries` (تأكد من وجود الإمارات السبع).
- **السيرفر:** `foundingDate`/`registrationNumber`/`clubType` اختيارية؛ إضافة whatsapp، ظهور عام/داخلي لكل وسيلة تواصل، عضو جمعية عمومية، التخصصات والفئات المدربة، الدبوس (`latitude`/`longitude`)؛ توسيع `/clubs/public` بالحقول العامة فقط.
- **التصميم:** dash-05-club-form + قسم «أقرب نادي» في site-01/02. الصفحة العامة للأندية/النادي: **يحتاج قرار تصميم** (CLAUDE.md §2).
- **الهيدر (قرار المالك 2026-12-01):** اربط `ClubFinderCard` في قائمة «ألعاب القوى» بالهيدر بقسم «أقرب نادي» أو بصفحة الأندية، وجرّبه. هو الآن يشير إلى `/athletics#clubs` والقسم مخفي.
- **من الاتحاد:** قائمة الأندية وبياناتها ومواقعها.
- **السكيلز:** كالمرحلة 1.
- **القبول:** نادي يُضاف بدبوس من الداشبورد ويظهر في البحث مرتب بالأقرب؛ وسيلة التواصل «الداخلية» لا تخرج في أي استجابة عامة (اختبار)؛ موقع الزائر لا يُرسل للسيرفر ولا يُحفظ.

### المرحلة 3 — اللاعب، المدرب، الحكم (L، أيام 5–6)
- **الموديولات:** `athletes`، `coaches`، `officials`. قراءة عامة تفصيلية للاعب، وقراءة عامة للمدربين (غير موجودة)، وثلاث شاشات داشبورد.
- **التصميم:** **يحتاج قرار تصميم** — لم يوجد تصميم لها في الريبو ولا الـzips (القرار P1).
- **من الاتحاد:** السجلات، الصور، وموافقات نشر بيانات القُصّر.
- **القبول:** لا بيانات شخصية حساسة في أي استجابة عامة (اختبار لكل موديول)؛ لا أسماء تجريبية على الموقع.

### المرحلة 4 — الفعاليات (L، أيام 7–9)
- **المرجع:** `docs/design-specs/events/2026-09-29-events-design.md` و`...-plan.md` (خطة جاهزة، لا تُعاد كتابتها).
- **قبل البدء:** حسم القرارات الحاجزة D-1 (أنواع الفعاليات)، D-7 (الوثائق)، D-13 (سكشن الرئيسية).
- **من الاتحاد:** قائمة الفعاليات وأنواعها.
- **القبول:** معايير الـspec نفسه.

### المرحلة 5 — ما قبل النشر (M، يوم 10)
- CI أخضر كامل (ما لم يُصلح في المهمة 1؛ القائمة في `phase-5-remaining-failures.md`).
- إزالة أو إدخال المحتوى الحقيقي لكل placeholder (الرعاة، الشركاء، المجلس، اللجان، الهاتف، السياسات).
- إصلاح محرر الخبر لمستخدم النشر.
- إغلاق Swagger في الإنتاج، `/health` يفحص القاعدة، trust-proxy، backups، monitoring.
- sitemap يشمل الأخبار؛ فهرسة الألبومات؛ robots حسب الدومين.
- استرجاع كلمة السر (القرار P7).
- السكيلز: `security-review`، `engineering:deploy-checklist`، `web-perf`، `searchfit-seo:seo-audit`.
- **القبول:** CI أخضر، وقائمة deploy-checklist كاملة، ولا placeholder في أي صفحة منشورة.

### بعد العشرة أيام — البيانات الرياضية الكبيرة
البطولات، النتائج، التصنيفات، الأرقام القياسية (تحل محل الصندوق المؤقت)، المنتخبات. لا data models ولا spec: تحتاج brainstorming مستقل.

---

## 4. القرارات المعلقة

| # | القرار | الافتراضي إن لم يُحسم | صاحبه |
|---|---|---|---|
| P1 | أين تصميمات صفحات اللاعب/المدرب/الحكم/النادي العامة؟ | المرحلة 3 لا تبدأ | المالك |
| P2 | أي صفحات أخرى داخل تسليم العشرة أيام؟ | المراحل 1–5 فقط | المالك |
| P3 | دمج PR #4 قبل بدء المرحلة 1؟ | يُدمج أولًا | المالك |
| P4 | قياس المسابقة: الفورم فيه 3 (زمن، مسافة/ارتفاع، نقاط) والقائمة تعرض «مسافة» و«ارتفاع» منفصلين | الثلاثة (الفورم هو مصدر الإدخال) | المالك |
| P5 | سنة ميلاد تقع في فئتين (حالة غير مرسومة) | تظهر الفئتان بنطاق مواليد كل واحدة، `PENDING FIGMA BACK-SYNC` | المالك |
| P6 | التصميم يلوّن كل تخصص بتدرج مختلف (بنفسجي، بني، زيتي) خارج الهوية | صورة الغلاف، أو أرضية سوداء بدونها | المالك |
| P7 | استرجاع كلمة السر ومزود البريد ضمن التسليم؟ | خارجه، وإخفاء الرابط | المالك |
| P8 | الفعاليات D-1، D-7، D-13 (وباقي D-x في الـspec) | المرحلة 4 لا تبدأ في أجزائها | المالك/الاتحاد |
| P9 | سياسة نشر بيانات وصور اللاعبين تحت 18 سنة | لا تُنشر | الاتحاد |
| P10 | دور طباعة «عرض رقمي» (PB-GAP، CLAUDE.md §7) | الأرقام القياسية تستخدم Text Style قائم | مالك الديزاين سيستم |
| P11 | بطاقة «الصفحات» للتخصصات في الداشبورد بعد التحويل | تختفي | المالك |
| P12 | أزرار «معاينة» في تصميمات الداشبورد: لا توجد معاينة مسودة في النظام | تفتح الصفحة المنشورة | المالك |

## 5. المخاطر

- **الوقت:** 10 أيام لأربع مراحل كبيرة بلا هامش. أي قرار معلق (P1، P8) يوقف مرحلته.
- **CI أحمر:** لا شبكة أمان ضد الانحدار حتى يُصلح.
- **قاعدتا بيانات:** `api/.env` المحلي يشير لقاعدة محلية؛ المحتوى المدخل محليًا لا يظهر على الرابط.
- **الصلاحيات الجديدة** لازم تدخل كتالوج القاعدة المنشورة بعد النشر، وإلا الشاشات الجديدة لا تظهر لأحد.
  - من Render Shell، مرة واحدة بعد ما النشر يخلص: `BOOTSTRAP_ADMIN_EMAIL='<إيميل الأدمن الموجود>' BOOTSTRAP_ADMIN_PASSWORD='<باسورد قوي>' node dist/bootstrap-admin.js`. الباسورد يكون قوي، والإيميل منسوخ بالظبط.
  - السبب: `seed-admin.ts` (`seedAdminUser`) بيسيب الحساب زي ما هو (الباسورد والأدوار والحالة) لو الإيميل مطابق بس. لو مش مطابق، بيعمل Super Admin جديد بالباسورد ده. بعد التشغيل راجع شاشة المستخدمين.
  - السكريبت بيضبط دور Super Admin على الكتالوج كامل، وبيعمل قسمي `VIDEO_LIBRARY` و`PHOTO_GALLERY` في الرئيسية لو مش موجودين بس، من غير ما يعدّل أي قسم موجود. اقرا سطور `[bootstrap]` اللي بيطبعها.
  - ما تشغّلش `npm run bootstrap:admin` على السيرفر: بيعمل `nest build` الأول، وده بيكتب `dist/` من جديد تحت السيرفر وهو شغال. `bootstrap-admin.ts` نفسه مفيهوش `assertSafeDevTarget`.
  - `npm run sync:permissions` هو بس اللي بيرفض الإنتاج عمدًا (`assertSafeDevTarget` في `api/src/sync-permission-catalogue.ts:35`).
- **دقة المحتوى:** الأرقام القياسية الإماراتية من مصدر غير رسمي.
- **Render المجاني:** النوم قد يجعل `fetchPublic` (مهلة 4 ثوان) يرجع `null`.
- **قرص E: البطيء:** انظر CLAUDE.md §32 عند تشغيل السيرفرات.

---

## 6. المرحلة 1 بالتفصيل

## Global Constraints

- **Git قراءة فقط** (CLAUDE.md §33). خطوة «Commit» = اكتب أوامر `git add` (مسارات كاملة من جذر الريبو) و`git commit` للمالك، وقل هل كل commit يكسر الـbuild لوحده. نهاية الرسالة: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- لا كلمة سر ولا مفتاح في أي ملف أو رسالة. تسجيل دخول الداشبورد يكتبه المالك بنفسه.
- كل دالة جديدة arrow، وكل ملف تلمسه تتحول دواله (CLAUDE.md §30، باستثناء class methods وأخواتها).
- لا ألوان ولا مقاسات ولا breakpoints من خارج التوكنز (CLAUDE.md §2، §16). صور التصميم مرجع شكل فقط.
- اقرأ قبل أي UI: `docs/design-system/UAEAF-GLOBAL-VISUAL-DESIGN-PROTOCOL.md`. وقبل السيرفر: `docs/engineering/UAEAF-ENGINEERING-OPERATING-MODEL.md`.
- قبل كود Next.js: دليل النسخة في `node_modules/next/dist/docs/`.
- زاوية خطوط الهوية لا تنعكس في RTL، ولا تمر تحت نص.
- عربي وإنجليزي لكل نص؛ RTL أصلي لا مرآة.
- أي guard يتفحص وقت التنفيذ لا وقت الطلب (CLAUDE.md §31) وله اختبار أحمر.
- الأوامر: `cd api && npm test -- <path> --runInBand` · `cd apps/web && npx vitest run <path>` · `cd apps/dashboard && npx vitest run <path>` · `npm run test:guards:core` (نهاية كل مهمة سيرفر) · `npm run test:guards` (نهاية المرحلة والسيرفرات مقفولة) · `cd api && npm run generate:openapi` بعد أي تغيير route أو DTO.

## Review Focus

1. سنة ميلاد تقع في فئتين (تاريخ مرجعي غير 31/12) ← تظهر الفئتان. (المهمة 2)
2. الموسم الحالي بلا فئات منشورة، أو لا موسم حالي ← قسم الفئات وchip الخاص به يختفيان، والصفحة تعمل. (المهمة 10)
3. الحاسبة بأرقام عربية `٢٠١٠` أو سنة مستقبلية أو فارغة ← نتيجة صحيحة أو رسالة، لا `NaN`. (المهمة 2)
4. حذف رمز فئة مستخدم في مسابقة ← رفض `ageCategoryInUse`. (المهمة 5، على مسار المهمة 3)
5. تعديل مسابقتين من تبويبين ← لا تضيع إحداهما (كتابة ذرية لكل مسابقة). (المهمة 5)

## قائمة التسجيل لأي نوع جديد (تُستخدم في المهام 3، 5، 8)

اسم النوع = اسم الـcollection. أضفه إلى:
`api/src/common/constants/workflow-entity-types.ts` · `permission-resources.ts` · `entity-content.ts` (`PUBLISH_REQUIREMENTS`, `REVISION_READ_FIELDS`) · `api/src/common/authz/capability-map.ts` (وخريطة المجال المجاورة) · `media-references.ts` (`SCANNED_COLLECTIONS`) · `role-templates.ts` (نفس قالب `disciplines`) · `apps/dashboard/src/lib/admin/resource-domains.ts` و`editorial-entities.ts` · `apps/dashboard/messages/{ar,en}.json` (مفتاح `entity_<type>`).
مسارات التحرير والنشر منقولة كما هي من `about-federation-page.controller.ts`: `GET :id/editorial-state`، `POST :id/publish|submit|publish-approved|restore`. القراءة العامة من `publications → revisions` (مثل `AboutFederationPagesService.liveVersion`)، لا من صف المسودة. التحقق: `npm run test:guards:core` أخضر.

---

### Task 1: خط الأساس وإزالة العوائق (S)

**Files:** Modify: `apps/dashboard/tsconfig.json` (أو `package.json` حسب السبب الجذري) · `api/src/bootstrap/seed-admin.spec.ts` · `api/src/bootstrap/migrate-delete-to-archive.spec.ts` · المكوّن الذي يرفضه `apps/web/src/**/interaction-state-contract.spec.ts`.

**Produces:** dashboard type-check وunit tests خضراء، وقائمة مكتوبة بأي فشل متبقٍ (lint/e2e) للمرحلة 5.

- [ ] شغّل وسجّل النتيجة قبل أي تعديل: `npm test -- --runInBand` في api؛ `npx vitest run` و`npx tsc --noEmit` في web وdashboard.
- [ ] استخدم `superpowers:systematic-debugging` لـ`TS2307` (مرتبط بـcommit `5b2922a`)، وأصلح السبب الجذري.
- [ ] صحّح الاختبارين في api: المتوقع `heroSlides:Archive` لا `Delete`، و`scope: null` ضمن المقارنة. تأكد أن السلوك هو المقصود قبل تعديل التوقع.
- [ ] أصلح اختبار «hover بدون pressed» في المكوّن نفسه لا في الاختبار.
- [ ] تحقق: الأوامر أعلاه؛ لا فشل جديد. ثم أوامر الـcommit.

### Task 2: قواعد الفئات العمرية المشتركة (S)

**Files:** Create: `packages/content/athletics/age.ts`, `packages/content/athletics/index.ts` · Modify: `packages/content/package.json` (export `./athletics`) · Test: `apps/web/src/lib/athletics/age.spec.ts` (اختبارات `packages/content` لا يشغلها أي config حالي).

**Produces:**
```ts
export type AgeBasis = 'AgeAtDate' | 'BirthDateRange';
export type AgeCategoryRow = { code: string; minAge: number | null; maxAge: number | null; bornFrom: string | null; bornTo: string | null }; // 'YYYY-MM-DD'
export type BirthRange = { from: string | null; to: string | null }; // inclusive
export const birthRangeOf: (basis: AgeBasis, row: AgeCategoryRow, referenceDate: string | null) => BirthRange;
export const findOverlaps: (ranges: { code: string; range: BirthRange }[]) => [string, string][];
export const findGaps: (ranges: { code: string; range: BirthRange }[]) => [string, string][];
export const categoriesForBirthYear: (basis: AgeBasis, rows: AgeCategoryRow[], referenceDate: string | null, year: number) => string[]; // row order
export const parseBirthYear: (input: string, currentYear: number) => number | null;
```
`minAge`/`maxAge` أعمار مكتملة **شاملة** في التاريخ المرجعي (تحت 16 = `14..15`).

- [ ] اكتب الاختبارات بهذه القيم، المرجع `2026-12-31`:
  - `12..13` → `{from:'2013-01-01', to:'2014-12-31'}`؛ `14..15` → `2011-01-01..2012-12-31`؛ `20..null` → `{from:null, to:'2006-12-31'}`.
  - 29 فبراير: مرجع `2028-02-29`، `1..1` → `2026-03-01..2027-02-28`.
  - `categoriesForBirthYear(..., 2010)` → `['U18']`؛ وبمرجع `2026-06-30` → `['U16','U18']`.
  - `U16 14..15` مع `U18 15..17` → `findOverlaps` = `[['U16','U18']]`؛ `12..13` ثم `16..17` → فجوة واحدة.
  - `parseBirthYear('٢٠١٠', 2026)` → `2010`؛ `''`، `'abc'`، `'2030'`، `'1800'` → `null` (المقبول `1900..currentYear`).
- [ ] شغّل وتأكد من الفشل، نفّذ، شغّل وتأكد من النجاح: `cd apps/web && npx vitest run src/lib/athletics/age.spec.ts`.
- [ ] أوامر الـcommit.

### Task 3: سيرفر الفئات العمرية `ageCategorySets` (M)

**Files:** Create: `api/src/modules/athletics/age-category-sets/{schemas/age-category-set.schema.ts, dto/*, age-category-rules.ts, age-category-sets.{controller,service,repository,module}.ts}` + specs · Modify: `api/src/app.module.ts` + قائمة التسجيل.

**Consumes:** `Season` (`isCurrent`)، `PublishingService`، `PublicationsService`، منطق المهمة 2.

**Produces:**
- Schema `ageCategorySets`: `seasonId` (فريد partial على `archivedAt: null`)، `basis`، `referenceDate: string|null`، `categories[]: {_id, name: LocalizedText, code, minAge, maxAge, bornFrom, bornTo}` (الترتيب = ترتيب المصفوفة)، `publicationState`، `publishDate`، `publishedBy`.
- `POST /age-category-sets` `{seasonId, copyFromSeasonId?}` (Create) · `GET /age-category-sets?seasonId=` (Read) · `PATCH /:id` `{basis, referenceDate, categories}` (Update + `assertCanEdit`) · `GET /public/current` (`null` إن لا موسم حالي أو لا منشور) · `DELETE /:id`، `POST /:id/unarchive` · مسارات التحرير.
- رموز الرفض: `ageCategoryOverlap` (400)، `ageCategoryDuplicateCode` (400)، `ageCategoryInUse` (409).

- [ ] `age-category-rules.ts` نسخة من منطق المهمة 2 بين `// RULE-START` و`// RULE-END`، مع اختبار تطابق النصين (نمط `api/src/common/utils/sponsorship-window.util.spec.ts`) — الـAPI لا يقدر يستورد الـworkspace.
- [ ] اختبارات: التداخل يُرفض ولا يُكتب شيء؛ الفجوة تُقبل؛ الرمز المكرر يُرفض؛ النسخ من موسم آخر ينتج مسودة بنفس الصفوف و`_id` جديدة؛ المسودة لا ترجع من `public/current`؛ بعد تعديل منشور يظل العام على اللقطة القديمة.
- [ ] نفّذ، ثم قائمة التسجيل، ثم `generate:openapi` و`test:guards:core`، ثم أوامر الـcommit.

### Task 4: داشبورد الفئات العمرية (M) — تصميم dash-04 / dash-04b

**Files:** Create: `apps/dashboard/src/app/[locale]/(app)/athletics/age-categories/page.tsx` · `src/app/api/admin/age-category-sets/**` · `src/components/admin/athletics/age-category-editor.tsx` · `src/lib/admin/athletics/{requests.ts, age-categories-screen.ts}` · Modify: `src/lib/navigation.ts` (مجموعة `ATHLETICS_SCREENS` بنفس نمط `EVENTS_SEASONS_SCREENS`)، `messages/{ar,en}.json`.

**Consumes:** routes المهمة 3، `@uaeaf/content/athletics`، `approval-flow.tsx`، `use-unsaved-guard.ts`. النمط: `seasons` (`lib/admin/seasons/{requests,route-support,seasons-screen}.ts`).

- [ ] اختبارات: الـBFF يرفض body غير صالح بـ400؛ المحرر يعرض «يعني مواليد» من `birthRangeOf`؛ التداخل يعطّل الحفظ ويذكر السبب؛ تغيير الموسم مع تعديلات غير محفوظة يسأل قبل الرمي؛ بدون `ageCategorySets:Read` لا رابط ولا شاشة.
- [ ] نفّذ: اختيار الموسم، «نسخ من موسم»، أساس الحساب، الصفوف بإعادة ترتيب (يدعم الكيبورد)، صندوق التحقق، معاينة الحاسبة، لوحة النشر.
- [ ] تحقق بصري 1440/768/390 AR+EN+dark، ثم أوامر الـcommit.

### Task 5: سيرفر التخصصات والمسابقات (M)

**Files:** Modify: `api/src/modules/athletics/disciplines/**` (schema، DTOs، service، controller، module) + specs + قائمة التسجيل (النوع `disciplines`، أضف فعل `Publish`).

**Produces:**
- حقول جديدة: `about: LocalizedText|null`، `shareImageId`، `seo` (`PageSeo`)، `competitions[]`، `publicationState` (default `'Draft'`)، `publishDate`، `publishedBy`؛ تشغيلية `select: false`: `isVisible` (true)، `isAvailableInClubs` (true)، `displayOrder`، `hiddenCompetitionIds`. `isInternationallyCertified` تصبح اختيارية (default false). `description` ≤ 180 حرف لكل لغة.
- `Competition`: `{_id, slug, name, measurement: 'Time'|'DistanceHeight'|'Points', genders: ('Men'|'Women'|'Mixed')[] (≥1), minAgeCategoryCode: string|null, description, rules: LocalizedText[], imageId, records: {scope: 'World'|'National', gender, mark: string, athleteName: LocalizedText, place: LocalizedText|null, date: string|null, sourceUrl: string|null}[]}`. `slug` فريد داخل التخصص، و`(scope, gender)` فريد داخل المسابقة.
- `POST /:id/competitions` · `PATCH /:id/competitions/:competitionId` · `DELETE /:id/competitions/:competitionId` · `PUT /:id/competitions/order` (Update، كتابة ذرية `$push`/`$set` موضعي/`$pull`).
- `PATCH /:id/visibility` `{isVisible?, isAvailableInClubs?}` · `PATCH /:id/competitions/:competitionId/visibility` · `PUT /disciplines/order` (Publish).
- `GET /disciplines/public` و`GET /disciplines/public/:slug` (معلنة قبل `:id`): اللقطة المنشورة + الأعلام الحالية، بالترتيب، بلا المخفي.

- [ ] اختبارات: المخفي لا يرجع و`public/:slug` له = `null`؛ غير المتاح يرجع بـ`isAvailableInClubs: false`؛ المسودة لا ترجع؛ لا `createdBy`/`updatedBy` في العام؛ تعديل مسابقتين متتالي من نسختين قديمتين يحفظ الاثنين؛ slug مكرر يُرفض؛ أرشفة تخصص فيه مسابقات أو مشار إليه من `athletes`/`coaches`/`officials`/`athleteCoachHistory` تُرفض بـ`disciplineInUse`؛ `minAgeCategoryCode` غير موجود في فئات الموسم الحالي يُرفض؛ حذف رمز مستخدم من الفئات يُرفض `ageCategoryInUse`.
- [ ] نفّذ، `generate:openapi`، `test:guards:core`، أوامر الـcommit.

### Task 6: داشبورد التخصصات والمسابقات (M) — تصميم dash-01..03

**Files:** Create: `apps/dashboard/src/app/[locale]/(app)/athletics/disciplines/{page.tsx, new/page.tsx, [id]/edit/page.tsx, [id]/competitions/new/page.tsx, [id]/competitions/[competitionId]/edit/page.tsx}` · `src/app/api/admin/disciplines/**` · `src/components/admin/athletics/{disciplines-board,discipline-form,competition-form,records-fields,icon-picker}.tsx` · `src/lib/admin/athletics/disciplines-screen.ts`.

**Consumes:** routes المهمة 5، فئات الموسم (المهمة 3)، رفع الصور `api/admin/media-assets/upload`.

- [ ] اختبارات: المفتاحين يرسلان لمسار `visibility` وحدهما؛ بدون `disciplines:Publish` المفاتيح معطلة بسبب مقروء؛ فشل الحفظ يُبقي ما كتبه المستخدم؛ رفض `disciplineInUse` يظهر بنصه.
- [ ] نفّذ: القائمة (ترتيب، مفتاحين، مسابقات مطوية)، فورم التخصص (عربي/إنجليزي، أيقونة، وصف قصير بعداد 180، غلاف 1600×900، مشاركة 1200×630، about، SEO)، فورم المسابقة + حقول الرقمين القياسيين للرجال والسيدات.
- [ ] تحقق بصري ثم أوامر الـcommit.

### Task 7: صفحة التخصص على الموقع (M) — تصميم site-02 / site-03

**Files:** Create: `apps/web/src/app/[locale]/athletics/disciplines/[slug]/page.tsx` · `src/components/pages/athletics/{discipline-hero,discipline-switcher,competition-card,record-box,availability-badge,nearest-clubs}.tsx` · `src/lib/athletics/athletics-data.ts` · `messages/{ar,en}/athletics.json` · Modify: `src/i18n/messages.ts` (مثل `seasons`).

**Consumes:** `GET /disciplines/public*`، `fetchPublic`، `BrandStreaks`، `PageHero`/`Surface`/`EmptyState`.

**Produces:** `fetchDisciplines()`، `fetchDiscipline(slug)`، `NearestClubs({ clubs: NearestClubCard[] })` حيث `NearestClubCard = { name, emirate, disciplines, ageCodes, latitude, longitude, phone, whatsapp, website }` — مصفوفة فارغة ← لا يرسم شيئًا.

- [ ] اختبارات: slug غير موجود → 404؛ شارة «غير متاح حاليًا» تظهر عند `false` فقط؛ المسابقة ترسو بـ`id={slug}`؛ صندوق القياسي يظهر الموجود فقط ويختفي بدون سجلات؛ العلامة `dir="ltr"`؛ `NearestClubs` الفارغ يرجع `null`.
- [ ] نفّذ بالترتيب المرسوم (breadcrumb وchips، المبدّل، المسابقات بقانون مطوي على الموبايل، السابق/التالي)، بأرضية الهوية حسب القرار 10 وP6، و`BrandStreaks` بلا تداخل مع النص.
- [ ] metadata من `seo`، وbreadcrumb JSON-LD. تحقق بصري ثم أوامر الـcommit.

### Task 8: سيرفر صفحة ألعاب القوى `athleticsPage` (S)

**Files:** Create: `api/src/modules/athletics/athletics-page/**` + قائمة التسجيل + `app.module.ts`.

**Produces:** وثيقة واحدة: `isActive` (default **false**، `select: false`)، `hero {title, description, imageId}`، `whatIs {title, body, imageId, foundingYear (default 1974)}`، `startSteps[3] {title, body}`، `faq[] {_id, question, answer}`، `sectionOrder` و`hiddenSections` على المفاتيح `'whatIs'|'disciplines'|'ages'|'start'|'clubs'|'faq'` (default المخفي `['clubs']`)، `seo`. `PUBLISH_REQUIREMENTS: ['hero','whatIs']`.
Routes: `GET /athletics-page/draft` (Read) · `PATCH /athletics-page/draft` upsert (Update + `assertCanEdit`) · `PATCH /:id/active` (Publish) · `GET /public` (`{isActive:false}` فقط عند الإيقاف) · مسارات التحرير.

- [ ] اختبارات: الإيقاف لا يسرّب محتوى؛ المسودة لا تظهر؛ الحفظ الأول ينشئ صفًا واحدًا والثاني يعدله؛ `clubs` مخفي افتراضيًا؛ مفتاح قسم غير معروف يُرفض؛ استرجاع نسخة لا يغير `isActive`.
- [ ] نفّذ، `generate:openapi`، `test:guards:core`، أوامر الـcommit.

### Task 9: داشبورد صفحة ألعاب القوى (S) — تصميم dash-06

**Files:** Create: `apps/dashboard/src/app/[locale]/(app)/athletics/content/page.tsx` · `src/app/api/admin/athletics-page/**` · `src/components/admin/athletics/page-editor.tsx`. النمط: `components/admin/about-federation/`.

- [ ] اختبارات: مفتاح التفعيل يحتاج `athleticsPage:Publish`؛ الهيرو لا يُخفى ولا يُرتب؛ حارس التعديلات غير المحفوظة يعمل.
- [ ] نفّذ، تحقق بصري، أوامر الـcommit.

### Task 10: صفحة `/athletics` والتحويل والـSEO (M) — تصميم site-01

**Files:** Modify: `apps/web/src/app/[locale]/athletics/page.tsx` · `src/app/[locale]/disciplines/page.tsx` (`permanentRedirect` إلى `/{locale}/athletics#disciplines`) · `src/lib/pages/{public-pages.ts, indexability.ts, built-routes.ts}` · `src/app/sitemap.ts` · بطاقة التخصصات في `apps/dashboard/src/lib/admin/activatable-pages.ts` (P11) · Create: `src/components/pages/athletics/{athletics-hero,what-is,discipline-explorer,age-section,age-calculator,start-steps,athletics-faq}.tsx`.

**Consumes:** `GET /athletics-page/public`، `GET /disciplines/public`، `GET /age-category-sets/public/current`، `GET /clubs/public`، `@uaeaf/content/athletics`، `NearestClubs` (المهمة 7).

**أقرب نادي (القرار 2):** تُبنى هنا فلاتر الإمارة والتخصص والفئة وزر «استخدم موقعي» وترتيب المسافة داخل `NearestClubs`، وتُختبر ببيانات fixtures (الترتيب بالأقرب، كل فلتر، رفض إذن الموقع يُبقي القائمة). حتى المرحلة 2 تمرر الصفحة مصفوفة فارغة (القراءة الحالية بلا موقع ولا إمارة)، والخريطة تُضاف وقتها.

- [ ] اختبارات: الصفحة غير النشطة ← شاشة «قيد التجهيز» وnoindex وخارج sitemap؛ الأقسام تتبع `sectionOrder` و`hiddenSections`؛ لا فئات منشورة ← قسم `#ages` وchip الخاص به يختفيان؛ صفر أندية ← إحصائية الأندية لا تظهر؛ الحاسبة تقبل `٢٠١٠` وتعرض فئتين عند التقاطع؛ تبويبات التخصصات تعمل بالأسهم (نمط WAI-ARIA Tabs)؛ معرّفات الأقسام `what-is, disciplines, ages, start, clubs, faq`.
- [ ] نفّذ. انقل مدخل `athletics` من `PREPARING_PAGES` إلى `PUBLIC_PAGES`. الإحصائيات محسوبة (لا أرقام يدوية غير سنة التأسيس). الحاسبة على الجهاز بلا حفظ ولا إرسال.
- [ ] موبايل الصفحة من Ch.5: اذكر صف الجدول لكل قرار، وعلّم `PENDING FIGMA BACK-SYNC`.
- [ ] `npx vitest run` كامل في web، `test:guards`، تحقق بصري، أوامر الـcommit.

### Task 11: المحتوى والتحقق النهائي والتسليم (M)

**Files:** Create: `docs/content/athletics-sources.md` (مصدر كل نص ورقم، ومصدر ورخصة كل صورة).

- [ ] ابحث المحتوى عربي/إنجليزي: 7 تخصصات ومسابقاتها وقوانينها المختصرة، الفئات للموسم الحالي (`U14, U16, U18, U20, SEN`)، خطوات البدء، الأسئلة الشائعة، الأرقام العالمية (World Athletics) والإماراتية. لا تختلق رقمًا: ما لا مصدر له يُترك فارغًا.
- [ ] صور من مصادر مجانية برخصة تسمح بالاستخدام (يفضّل بلا شرط نسب).
- [ ] أدخلها محليًا **من الداشبورد** وانشرها. المالك يسجل الدخول بنفسه في المتصفح.
- [ ] جرّب سياسة موافقة على `disciplines`: إرسال، اعتماد، نشر. ثم أزلها.
- [ ] تحقق: 1440/768/390، عربي وإنجليزي، light وdark، كيبورد كامل، `design:accessibility-review`، console بلا أخطاء.
- [ ] سلّم للمالك: أوامر git، ثم بعد النشر: `node dist/bootstrap-admin.js` على Render (§5، المخاطر)، ثم إدخال المحتوى على الداشبورد المنشور.
- [ ] تقرير بصيغة CLAUDE.md §26.

---

## 7. قالب برومبت أي جلسة تنفيذ لاحقة

1. **الدور** (tech lead + senior product designer، ردود بالعامية المصرية).
2. **السكيلز** بالاسم.
3. **المرحلة** من هذا الملف و**معايير قبولها**.
4. **الحدود:** ما يُسمح بتعديله وما لا يُسمح (CLAUDE.md §3، §33، لا كلمات سر).
5. **التحقق:** اختبارات + بصري 1440/768/390 عربي وإنجليزي + dark mode.
6. **التقرير:** بصيغة CLAUDE.md §26.
