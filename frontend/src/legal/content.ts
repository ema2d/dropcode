import type { Lang } from '../i18n/strings'

export type LegalDoc = 'terms' | 'privacy' | 'security'

export type LegalSection = { title: string; body: string[] }
export type LegalText = { title: string; updated: string; intro: string; sections: LegalSection[] }

/** Shown as "Last updated". Change it whenever the text changes. */
const UPDATED = '2026-12-09'

/* ------------------------------------------------------------------ Terms of use */

const termsAr: LegalText = {
  title: 'شروط الاستخدام',
  updated: UPDATED,
  intro: 'تنظّم هذه الشروط استخدامك لخدمة Dropcode. ويُعدّ استخدامك للخدمة قبولًا بها، فإن لم توافق عليها فيُرجى عدم استخدام الخدمة.',
  sections: [
    {
      title: '١. الخدمة',
      body: [
        'Dropcode خدمة مجانية لنقل الملفات بين الأجهزة مؤقتًا باستخدام رمز مكوّن من خمس خانات، دون حاجة إلى إنشاء حساب.',
        'لا تتجاوز سعة الملف الواحد ١٠٠ ميجابايت. وتُحذف الملفات تلقائيًا بعد آخر تنزيل مسموح به أو عند انتهاء المدة المختارة، بحدٍّ أقصى سبعة أيام، وساعة واحدة للملفات التي تزيد على ٥٠ ميجابايت.',
      ],
    },
    {
      title: '٢. الاستخدام المقبول',
      body: [
        'يُحظر استخدام الخدمة لرفع أو مشاركة أيٍّ مما يلي:',
        '• أي محتوى يخالف الأنظمة المعمول بها في المملكة العربية السعودية أو في البلد الذي تستخدم الخدمة منه.',
        '• البرمجيات الضارة، أو الملفات المعدّة للاحتيال أو للاستيلاء على البيانات.',
        '• أي محتوى ينطوي على استغلال الأطفال أو الإساءة إليهم.',
        '• المحتوى الذي ينتهك حقوق الملكية الفكرية للغير.',
        '• البيانات الشخصية للغير دون إذنهم، أو المحتوى الذي يتضمن تهديدًا أو تشهيرًا أو تحريضًا.',
        'كما يُحظر استخدام الخدمة بطرق آلية تتجاوز الاستخدام المعتاد، أو محاولة تعطيلها أو تجاوز ضوابط الحماية فيها.',
      ],
    },
    {
      title: '٣. مسؤولية المستخدم',
      body: [
        'يتحمّل المستخدم وحده المسؤولية عن الملفات التي يرفعها، وعن الأشخاص الذين يشاركهم الرمز أو الرابط أو كلمة المرور.',
      ],
    },
    {
      title: '٤. حقوقنا',
      body: [
        'يحق لنا حذف أي ملف أو تقييد الوصول إلى الخدمة دون إشعار مسبق متى رأينا أن ذلك مخالف لهذه الشروط أو ضار بالخدمة أو بغيرها.',
        'نراجع البلاغات الواردة عبر صفحة «بلّغ عن ملف»، ولا يؤدي البلاغ وحده إلى حذف الملف.',
        'نتعاون مع الجهات الرسمية المختصة متى طلبت ذلك وفق الأنظمة، وقد يشمل ذلك تزويدها بسجلات العمليات الموضحة في سياسة الخصوصية.',
      ],
    },
    {
      title: '٥. إخلاء المسؤولية',
      body: [
        'تُقدَّم الخدمة «كما هي» دون أي ضمان صريح أو ضمني، بما في ذلك ضمان توافرها الدائم أو وصول الملفات أو سلامتها. ولا تُعدّ الخدمة وسيلةً لحفظ الملفات أو نسخها احتياطيًا.',
        'لا نتحمّل المسؤولية عن أي ضرر مباشر أو غير مباشر ينشأ عن استخدام الخدمة أو تعذّر استخدامها، في حدود ما تسمح به الأنظمة.',
      ],
    },
    {
      title: '٦. النظام الواجب التطبيق',
      body: ['تخضع هذه الشروط للأنظمة المعمول بها في المملكة العربية السعودية.'],
    },
    {
      title: '٧. تعديل الشروط',
      body: ['يجوز لنا تعديل هذه الشروط في أي وقت، ويسري التعديل من تاريخ نشره في هذه الصفحة. ويُعدّ استمرارك في استخدام الخدمة قبولًا بالشروط المعدّلة.'],
    },
    {
      title: '٨. التواصل',
      body: ['للاستفسارات المتعلقة بهذه الشروط: حساب X ‎@eemaddx. وللإبلاغ عن ملف مخالف: صفحة «بلّغ عن ملف».'],
    },
  ],
}

const termsEn: LegalText = {
  title: 'Terms of use',
  updated: UPDATED,
  intro: 'These terms govern your use of Dropcode. By using the service you accept them; if you do not agree, please do not use the service.',
  sections: [
    {
      title: '1. The service',
      body: [
        'Dropcode is a free service for temporarily transferring files between devices using a five-character code, without creating an account.',
        'A single file may not exceed 100 MB. Files are deleted automatically after the last permitted download or when the chosen period ends: at most seven days, and one hour for files larger than 50 MB.',
      ],
    },
    {
      title: '2. Acceptable use',
      body: [
        'You may not use the service to upload or share any of the following:',
        '• Any content that violates the laws of the Kingdom of Saudi Arabia or of the country from which you use the service.',
        '• Malware, or files intended for fraud or for obtaining data unlawfully.',
        '• Any content involving the exploitation or abuse of children.',
        '• Content that infringes the intellectual property rights of others.',
        '• Personal data of others without their consent, or content containing threats, defamation or incitement.',
        'You may also not use the service through automated means beyond normal use, or attempt to disrupt it or circumvent its protections.',
      ],
    },
    {
      title: '3. Your responsibility',
      body: ['You alone are responsible for the files you upload and for the people with whom you share the code, link or password.'],
    },
    {
      title: '4. Our rights',
      body: [
        'We may delete any file or restrict access to the service without prior notice whenever we consider it to breach these terms or to harm the service or others.',
        'We review reports submitted through the "Report a file" page; a report alone does not delete a file.',
        'We cooperate with the competent authorities when they so request in accordance with the law, which may include providing the activity records described in the Privacy Policy.',
      ],
    },
    {
      title: '5. Disclaimer',
      body: [
        'The service is provided "as is", without any express or implied warranty, including any warranty of continuous availability or of the delivery or integrity of files. The service is not a means of storing or backing up files.',
        'To the extent permitted by law, we are not liable for any direct or indirect damage arising from the use of, or inability to use, the service.',
      ],
    },
    {
      title: '6. Governing law',
      body: ['These terms are governed by the laws of the Kingdom of Saudi Arabia.'],
    },
    {
      title: '7. Changes',
      body: ['We may amend these terms at any time; an amendment takes effect when published on this page. Continued use of the service constitutes acceptance of the amended terms.'],
    },
    {
      title: '8. Contact',
      body: ['Questions about these terms: X account @eemaddx. To report a file: the "Report a file" page.'],
    },
  ],
}

/* ------------------------------------------------------------------ Privacy policy */

const privacyAr: LegalText = {
  title: 'سياسة الخصوصية',
  updated: UPDATED,
  intro: 'توضح هذه السياسة البيانات التي نعالجها عند استخدامك لخدمة Dropcode، والغرض من معالجتها، ومدة الاحتفاظ بها، والجهات التي قد تطّلع عليها.',
  sections: [
    {
      title: '١. محتوى الملفات',
      body: [
        'يُشفَّر الملف واسمه في متصفحك قبل إرسالهما، ولا يصل إلينا محتوى الملف أو اسمه بصيغة مقروءة.',
        'الملفات المحمية بكلمة مرور: لا يغادر مفتاح فك التشفير جهازك، ولا نستطيع فتح الملف أو معرفة اسمه.',
        'الملفات غير المحمية بكلمة مرور: يُحفظ مفتاح فك التشفير مع الملف ليتمكّن حامل الرمز من فتحه، ومن ثَمّ يكون فتحه ممكنًا من الناحية التقنية. ولا نطّلع على هذه الملفات إلا للتحقق من بلاغ وارد بشأنها أو تنفيذًا لطلب رسمي.',
      ],
    },
    {
      title: '٢. البيانات التي نجمعها',
      body: [
        'لا نطلب إنشاء حساب، ولا نجمع اسمًا أو بريدًا إلكترونيًا أو رقم هاتف. ونجمع ما يلي:',
        '• بيانات المشاركة: حجم الملف المشفّر، ومدة الاحتفاظ، وعدد مرات التنزيل المسموح بها والمتبقية، ووجود كلمة مرور من عدمه.',
        '• سجل العمليات: لكل عملية رفع أو تنزيل أو محاولة كلمة مرور خاطئة أو حذف أو بلاغ، نسجّل وقتها، وعنوان IP، والدولة التقريبية، ونوع المتصفح والجهاز ونظام التشغيل كما يرسلها المتصفح.',
        '• إحصاءات يومية مجمّعة، كعدد الملفات المرفوعة في اليوم، لا ترتبط بأي شخص.',
        '• عند الإبلاغ عن ملف: الرمز، وسبب البلاغ، وتفاصيله، ووسيلة التواصل إن قدّمتها.',
      ],
    },
    {
      title: '٣. أغراض المعالجة',
      body: [
        'نعالج هذه البيانات لتشغيل الخدمة، ولحمايتها من الإساءة والاستخدام الآلي، ولمراجعة البلاغات، وللامتثال للالتزامات النظامية والتعاون مع الجهات المختصة.',
      ],
    },
    {
      title: '٤. مدة الاحتفاظ',
      body: [
        'تُحذف الملفات وبيانات المشاركة تلقائيًا عند انتهاء المشاركة، بحدٍّ أقصى سبعة أيام.',
        'يُحتفظ بسجل العمليات دون مدة محددة لأغراض الأمان والامتثال النظامي.',
        'تُحذف البلاغات بعد مراجعتها، وتُحذف الإحصاءات اليومية بعد قرابة سنة.',
      ],
    },
    {
      title: '٥. الإفصاح عن البيانات',
      body: [
        'لا نبيع البيانات ولا نستخدمها للإعلان. وقد نفصح عن سجل العمليات للجهات الرسمية المختصة عند طلبها وفق الأنظمة.',
        'نعتمد على مزوّدي خدمات يعالجون البيانات لتشغيل الخدمة: Cloudflare (تخزين الملفات المشفّرة، والتحقق من المستخدمين، واستضافة الموقع)، وRailway (استضافة الخادم وقاعدة البيانات)، وTelegram (تنبيهات البلاغات إلى المشرف). ويطّلع هؤلاء المزوّدون على عنوان IP عند وصول الطلبات إليهم وفق سياساتهم.',
      ],
    },
    {
      title: '٦. ملفات تعريف الارتباط والتخزين المحلي',
      body: [
        'لا نستخدم ملفات تعريف ارتباط إعلانية أو أدوات تتبّع. ويحفظ الموقع في متصفحك لغة العرض وقائمة «ملفاتي» فقط، ولا تُرسل هذه القائمة إلينا.',
      ],
    },
    {
      title: '٧. حقوقك',
      body: [
        'يحق لك طلب الاطلاع على البيانات المتعلقة بك أو تصحيحها أو حذفها، وننظر في الطلب ما لم يتعارض مع التزام نظامي يوجب الاحتفاظ بها.',
      ],
    },
    {
      title: '٨. التواصل',
      body: ['لأي طلب أو استفسار يتعلق بالخصوصية: حساب X ‎@eemaddx.'],
    },
  ],
}

const privacyEn: LegalText = {
  title: 'Privacy policy',
  updated: UPDATED,
  intro: 'This policy explains which data we process when you use Dropcode, why we process it, how long we keep it, and who may access it.',
  sections: [
    {
      title: '1. File content',
      body: [
        'The file and its name are encrypted in your browser before they are sent; we never receive the content or the name of a file in readable form.',
        'Password-protected files: the decryption key never leaves your device, and we cannot open the file or learn its name.',
        'Files without a password: the decryption key is stored with the file so that whoever holds the code can open it; opening it is therefore technically possible for us. We access such files only to verify a report about them or to comply with an official request.',
      ],
    },
    {
      title: '2. Data we collect',
      body: [
        'We do not require an account and do not collect names, e-mail addresses or phone numbers. We collect the following:',
        '• Share data: the size of the encrypted file, the retention period, the permitted and remaining downloads, and whether a password is set.',
        '• Activity records: for every upload, download, wrong password attempt, deletion or report, we record the time, the IP address, the approximate country, and the browser, device and operating system as reported by the browser.',
        '• Aggregated daily statistics, such as the number of files uploaded per day, which are not linked to any person.',
        '• When you report a file: the code, the reason, the details and, if you provide one, a contact.',
      ],
    },
    {
      title: '3. Purposes',
      body: ['We process this data to operate the service, to protect it against abuse and automated use, to review reports, and to meet legal obligations and cooperate with the competent authorities.'],
    },
    {
      title: '4. Retention',
      body: [
        'Files and share data are deleted automatically when the share ends, after seven days at most.',
        'Activity records are kept without a fixed period for security and legal compliance.',
        'Reports are deleted once reviewed; daily statistics are deleted after about one year.',
      ],
    },
    {
      title: '5. Disclosure',
      body: [
        'We do not sell data or use it for advertising. We may disclose activity records to the competent authorities upon a lawful request.',
        'We rely on service providers that process data to run the service: Cloudflare (storage of encrypted files, bot protection and website hosting), Railway (server and database hosting) and Telegram (report alerts to the administrator). These providers see IP addresses when requests reach them, under their own policies.',
      ],
    },
    {
      title: '6. Cookies and local storage',
      body: ['We use no advertising cookies or trackers. The site stores only the display language and the "My files" list in your browser; that list is never sent to us.'],
    },
    {
      title: '7. Your rights',
      body: ['You may request access to, correction of, or deletion of data relating to you; we will consider the request unless a legal obligation requires us to keep the data.'],
    },
    {
      title: '8. Contact',
      body: ['For any privacy request or question: X account @eemaddx.'],
    },
  ],
}

/* ------------------------------------------------------------------ Security */

const securityAr: LegalText = {
  title: 'الأمان',
  updated: UPDATED,
  intro: 'صُمّمت خدمة Dropcode بحيث لا يمر محتوى الملفات عبر خوادمنا، ولا يُحتفظ بالملفات إلا للمدة اللازمة لنقلها. وتوضح هذه الصفحة وسائل الحماية المطبّقة.',
  sections: [
    {
      title: '١. التشفير في جهاز المرسل',
      body: [
        'يُشفَّر كل ملف واسمه في متصفح المرسل بخوارزمية AES-256-GCM قبل رفعه، ويُقسَّم الملف إلى أجزاء يُشفَّر كلٌّ منها على حدة، بحيث يُكتشف أي تعديل أو حذف أو إعادة ترتيب في البيانات ويُرفض فك تشفيرها.',
        'عند حماية الملف بكلمة مرور، يُشتق مفتاح التشفير من كلمة المرور في جهاز المرسل باستخدام PBKDF2 بستمئة ألف دورة، ولا يُرسل إلى الخادم سوى إثبات مستقل يُحفظ بعد معالجته بخوارزمية Argon2id. وبذلك يكون التشفير من طرف إلى طرف.',
      ],
    },
    {
      title: '٢. النقل والتخزين',
      body: [
        'تُرفع الملفات المشفّرة مباشرة إلى خدمة التخزين Cloudflare R2 عبر روابط مؤقتة موقّعة، يُحدَّد فيها حجم الملف أو الجزء بدقة. ولا تتجاوز صلاحية رابط التنزيل ستين ثانية.',
        'تتم جميع الاتصالات عبر HTTPS، ولا تحتوي أسماء الملفات المخزّنة على الرمز أو على اسم الملف الأصلي.',
      ],
    },
    {
      title: '٣. الحذف التلقائي',
      body: [
        'يُحذف الملف بعد آخر تنزيل مسموح به أو عند انتهاء مدته. وتعمل آلية تنظيف دورية كل خمس دقائق، إضافة إلى قواعد في خدمة التخزين تحذف أي ملف يتجاوز ثمانية أيام وأي رفع لم يكتمل خلال يوم.',
      ],
    },
    {
      title: '٤. الحماية من الإساءة',
      body: [
        'تُطبَّق حدود لعدد الطلبات لكل عنوان IP على الرفع والبحث عن الرموز ومحاولات كلمة المرور، ويُطلب التحقق من المستخدم (Cloudflare Turnstile) عند رصد سلوك آلي.',
        'لا تكشف الخدمة ما إذا كان الرمز مستخدمًا أو منتهيًا، ولا تُقفل المشاركة بسبب كلمات مرور خاطئة حتى لا يتضرر بقية المستلمين.',
      ],
    },
    {
      title: '٥. حماية الموقع',
      body: [
        'يطبّق الموقع سياسة أمان محتوى (CSP) تقصر الاتصال على خادم الخدمة وخدمة التخزين وخدمة التحقق، وتمنع تضمين الصفحات في مواقع أخرى. وتُنزَّل الملفات دائمًا كملفات عادية ولا تُعرض داخل الموقع.',
        'يرفض الخادم بدء التشغيل في بيئة الإنتاج إذا وُجد إعداد غير آمن، وتُراجع المكتبات المستخدمة وتُحدّث دوريًا.',
      ],
    },
    {
      title: '٦. البنية التحتية',
      body: [
        'تُستضاف الملفات المشفّرة لدى Cloudflare R2، والموقع لدى Cloudflare Pages، والخادم وقاعدة البيانات المؤقتة لدى Railway على شبكة خاصة لا يمكن الوصول إليها من الإنترنت.',
      ],
    },
    {
      title: '٧. الإبلاغ عن الثغرات',
      body: ['إذا اكتشفت ثغرة أمنية فنرجو إبلاغنا عبر حساب X ‎@eemaddx قبل الإفصاح عنها علنًا، وسنتعامل مع البلاغ بأولوية.'],
    },
  ],
}

const securityEn: LegalText = {
  title: 'Security',
  updated: UPDATED,
  intro: 'Dropcode is designed so that file content never passes through our servers and files are kept only as long as needed to transfer them. This page describes the protections in place.',
  sections: [
    {
      title: '1. Encryption on the sender\'s device',
      body: [
        'Every file and its name are encrypted in the sender\'s browser with AES-256-GCM before upload. The file is split into parts that are each encrypted separately, so any modification, removal or reordering of the data is detected and decryption is refused.',
        'When a file is protected by a password, the encryption key is derived from the password on the sender\'s device with PBKDF2 (600,000 iterations); the server receives only a separate proof, which it stores after hashing it with Argon2id. Encryption is therefore end to end.',
      ],
    },
    {
      title: '2. Transfer and storage',
      body: [
        'Encrypted files are uploaded directly to Cloudflare R2 storage through temporary signed links that fix the exact size of the file or part. A download link is valid for sixty seconds at most.',
        'All connections use HTTPS, and the names of stored objects contain neither the code nor the original file name.',
      ],
    },
    {
      title: '3. Automatic deletion',
      body: ['A file is deleted after its last permitted download or when its period ends. A cleanup process runs every five minutes, and storage rules additionally delete any file older than eight days and any upload not completed within one day.'],
    },
    {
      title: '4. Abuse protection',
      body: [
        'Per-IP request limits apply to uploads, code lookups and password attempts, and a human check (Cloudflare Turnstile) is required when automated behaviour is detected.',
        'The service never reveals whether a code is in use or has expired, and never locks a share because of wrong passwords, so other recipients are not affected.',
      ],
    },
    {
      title: '5. Website protection',
      body: [
        'The website applies a Content Security Policy that limits connections to the service API, the storage service and the bot check, and prevents the pages from being embedded in other sites. Files are always downloaded as ordinary files and are never displayed within the website.',
        'The server refuses to start in production if an unsafe setting is found, and the libraries in use are reviewed and updated regularly.',
      ],
    },
    {
      title: '6. Infrastructure',
      body: ['Encrypted files are hosted on Cloudflare R2, the website on Cloudflare Pages, and the server and temporary database on Railway on a private network that cannot be reached from the internet.'],
    },
    {
      title: '7. Reporting vulnerabilities',
      body: ['If you discover a security vulnerability, please report it to the X account @eemaddx before disclosing it publicly; we will treat the report as a priority.'],
    },
  ],
}

export const legalTexts: Record<LegalDoc, Record<Lang, LegalText>> = {
  terms: { ar: termsAr, en: termsEn },
  privacy: { ar: privacyAr, en: privacyEn },
  security: { ar: securityAr, en: securityEn },
}
