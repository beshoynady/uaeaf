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
