# الفشل المتبقي بعد المهمة 1 — مُرحَّل للمرحلة 5

مخرَج المهمة 1 في `UAEAF-completion-roadmap.md`. سُجّل في 2026-11-29 على الفرع `phase-1-athletics`، محليًا (Windows، Node 24).

## ما صار أخضر في المهمة 1

| الفحص | النتيجة |
|---|---|
| api unit (`--runInBand`، 6 أجزاء) | 2723/2723 |
| web vitest | 1497/1497 |
| dashboard vitest | 1803/1803 |
| `npm run test:guards` | api 268/268 · dashboard 107/107 · web 400/400 |
| `tsc --noEmit` | api وweb وdashboard بلا أخطاء |

فشل الـ dashboard في CI (`TS2307` على `mongoose` و`@nestjs/mongoose`) سببه أن مهمة `apps` لا تثبّت `api/node_modules`، و`api/` ليس workspace. أُضيفت خطوة `npm ci` داخل `api/` لمصفوفة dashboard فقط. التأكد النهائي يكون بتشغيل CI بعد الـ push (الـ workflow يعمل على `main` أو يدويًا من `workflow_dispatch`).

## lint: أخطاء موجودة قبل المرحلة 1 (عددها لا يزيد في أي مهمة)

### api: 10 أخطاء
- `src/modules/media-center/albums/albums.repository.ts:336`: `unicorn(no-thenable)`.
- `src/modules/media-center/albums/albums.public-filter.spec.ts:133`: `no-unsafe-optional-chaining`.
- `no-unused-vars` في 8 ملفات:
  - `src/common/utils/update-dto-null.spec.ts:2`
  - `src/modules/federation-governance/governance-page-activation.spec.ts:7`
  - `src/modules/federation-governance/federation-appointments/appointment-rules.service.spec.ts:3`
  - `src/modules/platform-administration/users/users.names.spec.ts:12`
  - `src/modules/media-center/seasons/seasons.service.spec.ts:18`
  - `src/common/authz/partial-update.spec.ts:591`
  - `src/bootstrap/seed-newsroom-demo.ts:72`
  - `src/modules/media-center/media-assets/media-assets.service.spec.ts:2`

### web: 17 خطأ
- `src/components/brand-kit/specimens.tsx:152`: `@next/next/no-html-link-for-pages`، يُبلَّغ 7 مرات على نفس السطر.
- `react-hooks` (setState داخل effect، أو قراءة ref أثناء الـ render)، 10 أخطاء:
  - `src/components/pages/home/sponsors/organizations-row-cinematic.tsx:105`
  - `src/components/pages/video/cinematic-heading.tsx:39`
  - `src/components/pages/video/library-filters.tsx:67`
  - `src/components/pages/video/use-video-gallery.ts:48,53`
  - `src/components/search/search-dialog.tsx:110,132,137`
  - `src/lib/motion/use-ambient-motion.ts:70`
  - `src/lib/search/client.ts:112`

### dashboard: 4 أخطاء
`react-hooks`:
- `src/components/admin/albums/album-photos.tsx:82`
- `src/components/admin/albums/people-picker.tsx:59`
- `src/lib/admin/albums/use-album-uploads.ts:53,84`

## api e2e: فشل 9 من 17 suite (29 من 98 اختبار)

الكود الذي تتحقق منه الاختبارات تغيّر، والـ e2e لم تُحدَّث معه. المهمة 1 لم تلمس كود تشغيل الـ api، فلم تُدخل أي فشل منها.

| الـ suite | أول سبب |
|---|---|
| `articles-publishing`، `media-upload` | الـ fixture تكتب `action: 'Delete'` في `permissions`، والـ enum الحالي يرفضها (ADR-0103: صارت `Archive`). |
| `auth-rbac` | 403 بدل 201 عند الإنشاء (`auth-rbac.e2e-spec.ts:186`)، والمرجّح أنه نفس سبب Delete→Archive في المنح. |
| `privilege-escalation` | الرمز المتوقع `ungrantablePermission`، والمستلم `forbidden` (`:109`). |
| `governance-cms-public` | 400 بدل 201 (`:228`): شكل الـ DTO تغيّر. |
| `public-api-cms-composition` | حقول `heroSlides` العامة تغيّرت (`ctaText/ctaUrl` ← `desktop/desktopLtr/eyebrow`…). |
| `workflow-engine`، `workflow-integrity` | 409 بدل 200 عند تعريف الـ workflow (`workflow-engine:145`، `workflow-integrity:222`). |
| `president-message-publishing` | المتوقع 409 `publishingPolicyMissing`، والمستلم 201 (`:481`): سلوك النشر بلا سياسة تغيّر، ويُحسم أيهما المقصود قبل تعديل التوقع. |

قبل تعديل أي توقع في المرحلة 5: يُتأكد أن السلوك الحالي هو المقصود (كما في المهمة 1)، وإلا فالعيب في الكود.

## لوحة المراجعة المشتركة: عيبان وُجدا في المهمة 11 (2026-12-01)

**لازم يتحلوا قبل تفعيل أي سياسة اعتماد على الإنتاج.** ظهرا عند تجربة سياسة على `disciplines`، لكنهما في اللوحة المشتركة `EditorialStatusPanel` ويصيبان كل نوع محتوى يستخدمها. موجودان قبل المرحلة 1 (`2381379`، 2026-09-13).

### العيب 2: «إعادة الإرسال للمراجعة» ترفض دائمًا (يُصلَح في المرحلة 5)
- **العَرَض:** بعد رفض المراجعة أو إعادتها، الضغط على «إعادة الإرسال للمراجعة» يرجع 400 `invalidRequest`، واللوحة تعرض «تعذّر قبول الطلب. راجع الحقول وحاول مجددًا.».
- **السبب:** اللوحة ترسل `resubmit` بجسم فارغ (`apps/dashboard/src/components/admin/editorial/status-panel.tsx`، `run(action, {})`). الـ API يشترط `revisionId` (`api/src/modules/workflow/workflow-instances/dto/resubmit-workflow-instance.dto.ts`، `@IsMongoId`).
- **الأثر:** المحتوى المرفوض أو المُعاد لا يرجع للمراجعة من الداشبورد أبدًا.
- **أثر ثانٍ (ظهر في التجربة):** إيقاف «تتطلب موافقة» يُرفض ما دامت على النوع مراجعة غير معتمدة، والمرفوضة منها (`assertNothingStranded`، `status ≠ Approved`). وهي حماية مقصودة من التعطّل في الاتجاهين. لكن لا طريق من الداشبورد لإنهاء مراجعة مرفوضة، ولا مسار لإلغاء مراجعة، فرفضٌ واحد يقفل السياسة على حالها.
- **نص مضلِّل في شاشة السياسات:** الرفض يظهر بعبارة «بدأت مراجعة جديدة منذ فتح هذه الصفحة»، والشاشة نفسها تعرض 0 مراجعات جارية. سبب التناقض أن العدّاد يحسب `InProgress` و`Returned` فقط، والحارس يحسب كل ما ليس `Approved`.
- **التصليح:** اللوحة ترسل معرّف المراجعة (revision) المحفوظة الحالية. القرار في المرحلة 5: هل يأتي المعرّف من حالة التحرير، أم يأخذ الـ API آخر مراجعة محفوظة بنفسه.

### العيب 1: «إعادة للتعديل» في سياسة من خطوة واحدة — DESIGN DECISION REQUIRED
- **العَرَض:** في سياسة من خطوة واحدة، «إعادة للتعديل» ترجع 400 `invalidRequest`.
- **السبب:** الـ API يعرض الإجراء `return` لكل مراجعة جارية (`api/src/modules/workflow/publishing/publishing.service.ts`، حساب `availableActions`)، ولو لم تكن هناك خطوة سابقة. اللوحة لا تجد خطوة سابقة، فترسل `returnedToStepId: ""`. الـ DTO يرفضها (`@IsMongoId`)، والخدمة أصلًا تشترط خطوة أسبق من الحالية.
- **مطلوب قرار المالك:**
  - **أ.** الزر يختفي حين لا توجد خطوة سابقة.
  - **ب.** «إعادة للتعديل» في الخطوة الأولى ترجع المحتوى للكاتب مسودةً (تغيير في سلوك الـ API).
- لا يُنفَّذ أيٌّ منهما قبل القرار.

### العيب 3: اللوحة تعرض «مسودة» لكل سجل منشور — **صُلِّح في المهمة 11 (2026-12-01)**

> صُلِّح بقرار المالك قبل الدمج، لأن المحتوى سيُدخَل على الإنتاج مباشرة بعده. التغيير: `case "Live"` في `status-panel.tsx`، وتصحيح الاختبارين. أثره على كل الأنواع التي لها لوحة نشر. ما تحت هذا السطر وصف العيب كما وُجد.

- **العَرَض:** بعد النشر، خانة «الحالة» في لوحة «الحالة والقرارات» تبقى «مسودة»، ولو بعد «تحديث الحالة» أو إعادة تحميل الصفحة. الـ API نفسه يرجّع `publicationState: "Live"`.
- **السبب:**
  - الحالة القياسية في المنصة `Live`: `api/src/common/constants/publication-states.ts`، ADR-0020.
  - `publicationStateLabel` في `status-panel.tsx` تقارن بـ`"Published"`، فتسقط في الافتراضي «مسودة».
  - `status-panel.spec.tsx` يستخدم `"Published"` أيضًا، فلا يكشف العيب.
- **الأثر:** على كل الأنواع التي تستخدم اللوحة. المحرر يرى المحتوى المنشور كأنه مسودة.
- **التصليح:** `case "Live"` بدل `"Published"`، وتصحيح الاختبارين.
- لا يمنع تفعيل السياسات، لكنه يربك قراءة الحالة.

### لا طريقة لحذف سياسة اعتماد — DESIGN DECISION REQUIRED
- **الواقع:** لا يوجد في الداشبورد ولا في الـ API ما يحذف سياسة اعتماد ويرجع النوع إلى وضع «لا سياسة».
  - إيقاف «تتطلب موافقة» يُبقي سجل السياسة بـ`workflowRequired: false`، ويُبقي تعريف الـ workflow وخطواته (`approval-configuration.service.ts`، `disable()`، مقصود حتى يرجع المعتمِدون أنفسهم عند إعادة التفعيل).
  - `DELETE /workflow-definitions/:id` أرشفة فقط، ولا تظهر في الداشبورد.
  - السياسات ليس لها `DELETE` أصلًا.
- **الأثر الحالي:** لا شيء على السلوك. حسب decision-log #44، السياسة الموقوفة تتصرف تمامًا مثل غياب السياسة (نشر مباشر).
- **مطلوب قرار المالك:** هل يلزم أصلًا أن يمكن حذف السياسة نهائيًا، أم يكفي إيقافها؟ إن لزم: من يملك الصلاحية، وماذا يحدث للتعريف وللمراجعات المنتهية المرتبطة به.
- **مثال قائم:** على القاعدة المحلية، بعد تجربة المهمة 11 (2026-12-01) بقيت على `disciplines` هذه السجلات:
  - سياسة موقوفة؛
  - التعريف «اعتماد disciplines» وخطوته؛
  - مراجعتان (instances) من التجربة.

## رابط `#clubs` في الهيدر — دين لمرحلة الأندية (قرار المالك 2026-12-01)
- **الرابط:** بطاقة «مجتمع ألعاب القوى — ابحث عن أقرب نادي لألعاب القوى» في لوحة «ألعاب القوى» بالهيدر (`apps/web/src/components/layout/cards/index.tsx`، `ClubFinderCard`، من قبل المرحلة 1).
- **المشكلة:** تشير إلى `/athletics#clubs`. القسم مخفي في المرحلة 1 (القرار 9)، فيفتح الرابط الصفحة من أعلاها.
- **سبب الترك:** القرار 14 يُبقي الهيدر كما هو.
- **يُعالَج في المرحلة التي تبني قسم الأندية:** إما يعمل الرابط بظهور القسم، أو تُزال البطاقة.
- **قرار المالك:** يُترك كما هو؛ الموقع ليس مفتوحًا للجمهور بعد، والبطاقة تذكير بأن الجزء ما زال قيد العمل. الربط مهمة في المرحلة 2 من الخطة.
- **بند يُتحقق منه قبل الإطلاق:** لو المرحلة 2 لسه ما خلصتش، الكارت يتخفى قبل فتح الموقع للجمهور.
- **ما فُحص:** لا رابط آخر إلى `#clubs` داخل الصفحات. الفحص شمل صفحة ألعاب القوى وصفحات التخصصات، بالعربية والإنجليزية.

## `/ar/contact`: تمرير أفقي 16px على الجوال وعرض 768 (من قبل المرحلة 1)
- **السبب:** نفس سبب decision-log #89. حركة `rise-scroll` تبدأ بإزاحة 16px نحو اليسار، وفي RTL تلك الحافة قابلة للتمرير. لكنها في صفحة التواصل موضوعة على `BrandBorder` (`apps/web/src/app/[locale]/contact/page.tsx`، و`contact-social.tsx`) خارج `Section`، فلم يشملها تصحيح #89.
- **القياس:** 391/375 عند 390، و769/753 عند 768، حتى يُمرَّر القسم إلى مكانه.
- **التصليح المقترح:** `overflow-x-clip` على الحاوية الأقرب لتلك العناصر، بنفس منطق #89، وقياس قبل وبعد.
- **بديل أعمق:** اقترحه /simplify في المهمة 11، ورُفض هناك لأنه يوسّع التغيير لصفحات لم تُفحص. هو قاعدة واحدة في `motion.css` بجانب الحركة: `:has(> .rise-scroll) { overflow-x: clip; }`. تغطي `Section` والتواصل وأي استخدام قادم، وبعدها تُحذف الإضافة من `Section`. يلزم قبلها فحص كل الصفحات التي تحمل `rise-scroll`.

## web vitest: `time-filter.spec.tsx` يفشل في أول يوم من كل شهر (من قبل المرحلة 1)
- **الاختبار:** «opens on the window the address already names» يتوقع `thisMonth` ويستلم `today`، لأن مدى «هذا الشهر» في أول الشهر يطابق مدى «اليوم» تمامًا.
- **الرصد:** 2026-12-01 في تشغيل المهمة 11 الكامل (1545/1547). الثاني كان مهلة 5 ثوانٍ في `site-header.test.tsx` تحت حمل الجهاز، ونجح منفردًا.
- **النطاق:** ملفات الأخبار لم تلمسها المرحلة 1.
- **التصليح المقترح:** تثبيت الساعة في الاختبار (`vi.setSystemTime`) على يوم من منتصف الشهر.

## عنوان `PageHero` في الكيت بلا حجم: يُطبع بحجم النص العادي (من قبل المرحلة 1)
- **القاعدة:** `.brand-page-hero__title` في `packages/brand-ui/content/content.css` تضع لونًا فقط، منذ أول commit للكيت (`988511d`). لا قاعدة عامة لـ`h1` في الموقع، فيرث العنوان 16px ووزن 400.
- **القياس (2026-12-01، 1440):** عنوان الهيرو 16px في `/ar/seasons` و`/ar/privacy` و`/ar/help`. الهيرو القديم `apps/web/src/components/ui/page-hero.tsx` يضع `text-h1` بنفسه، فلا تظهر عنده.
- **ما صُلِّح في المرحلة 1:** هيرو `/athletics` وهيرو صفحة التخصص فقط، بـ`text-display-xl` (Display XL، 64px/40px). الأساس: تصميم `Learn.dc.html:79` بـ64px وهي قيمة التوكن نفسها، وهو دور عنوان الهيرو في `page-hero.md` (هيرو الرئيس). تصميم صفحة التخصص 72px/44px بلا توكن، فأخذ الدور نفسه.
- **ما بقي — DESIGN DECISION REQUIRED:** أي دور طباعي لعنوان هيرو الكيت في بقية الصفحات (Display XL، أو H1 كما في الهيرو القديم). يُحدد مرة واحدة في `content.css`، ثم تُزال الإضافة من هيرو ألعاب القوى.

## عنوان `SectionHeading` في الكيت بلا حجم: يُطبع بحجم النص العادي (من قبل المرحلة 1) — DESIGN DECISION REQUIRED
قرار المالك 2026-12-01 (D1 في الخطة §2 بند 17): يتأجل للمرحلة 5.
- **القاعدة:** `.brand-section-heading__title` في `packages/brand-ui/content/content.css:21` تضع لونًا فقط، منذ أول commit للكيت (`988511d`). الـ JSDoc في `section-heading.tsx` يقول إن الحجم يأتي من مستوى العنوان، ولا قاعدة عامة لـ`h2` في الموقع، فيرث 16px ووزن 400.
- **المخالفة:** Chapter 4 (`04-Typography.md:98`) يضع H2 على 32px للديسكتوب و24px للموبايل، Bold.
- **القياس (2026-12-01، 1440):** «آخر الأخبار» في `/ar`، وعناوين `/ar/seasons/current`، كلها 16px ووزن 400.
- **سبب التأجيل:** التصليح في `content.css` يغيّر الرئيسية، وهي منطقة محمية (CLAUDE.md §3).
- **الصفحات اللي هتتأثر:** كل صفحة فيها `SectionHeading` (حسب البحث في `apps/web/src` يوم 2026-12-01):
  - الرئيسية `/`: الألبومات، والرعاة، والمنظمات، و`home-section-header`.
  - الأخبار: صفحة الخبر.
  - الألبومات: المعرض، والألبومات المرتبطة.
  - الرياضيون.
  - الحوكمة: مجلس الإدارة وأعضاؤه وهيكله، واللجان وصفحة اللجنة، وصفحة العضو، وكلمة الرئيس، والخطة الاستراتيجية، والرؤية والرسالة، واللوائح والسياسات.
  - المواسم: صفحة الموسم.
  - التواصل: قسم السوشيال.
  - ألعاب القوى وصفحات التخصصات: مصلَّحة محليًا.
  - بعض هذه الملفات يمرر حجمًا بنفسه (مثل `chapter-heading` و`scene-heading` و`home-section-header`)، فيُقاس كل واحد قبل التصليح وبعده.
- **عند التصليح:** يُشال `SECTION_TITLE` من `apps/web/src/components/pages/athletics/competition-card.tsx` ومن الملفات السبعة اللي بتستخدمه (commit `4954e0e`).
