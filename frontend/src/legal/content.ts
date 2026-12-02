import type { Lang } from '../i18n/strings'

export type LegalDoc = 'terms' | 'privacy'

export type LegalSection = { title: string; body: string[] }
export type LegalText = { title: string; updated: string; intro: string; sections: LegalSection[] }

/** Shown as "Last updated". Change it whenever the text changes. */
const UPDATED = '2026-12-03'

const termsAr: LegalText = {
  title: 'شروط الاستخدام',
  updated: UPDATED,
  intro: 'باستخدامك Dropcode أنت موافق على هذي الشروط. هي قصيرة، اقرأها.',
  sections: [
    {
      title: 'وش هو Dropcode',
      body: ['خدمة مجانية تنقل فيها ملف من جهاز لجهاز بكود من ٥ خانات. الملف مؤقت: ينحذف بعد آخر تحميل أو لما تنتهي مدته، وأقصى مدة ٧ أيام.'],
    },
    {
      title: 'الممنوع',
      body: [
        'ممنوع ترفع أو تشارك أي شي من هذي:',
        '• أي محتوى مخالف للأنظمة في المملكة العربية السعودية أو في البلد اللي أنت فيه.',
        '• برامج ضارة أو فيروسات، أو ملفات هدفها الاحتيال أو سرقة البيانات.',
        '• أي محتوى فيه استغلال أو إساءة للأطفال. هذا نبلّغ عنه الجهات المختصة فوراً.',
        '• ملفات تنتهك حقوق غيرك، مثل برامج أو كتب أو أفلام مقرصنة.',
        '• بيانات شخصية لناس ثانيين بدون إذنهم، أو محتوى فيه تهديد أو تشهير أو تحريض.',
      ],
    },
    {
      title: 'مسؤوليتك',
      body: ['أنت المسؤول عن الملفات اللي ترفعها وعن الناس اللي تعطيهم الكود. لا تشارك الكود إلا مع اللي تبيه يستلم الملف.'],
    },
    {
      title: 'وش نسوي إذا فيه مخالفة',
      body: [
        'أي أحد يقدر يبلّغ عن ملف من صفحة "بلّغ عن ملف". نراجع البلاغات بأسرع وقت، ونحذف أي ملف يخالف هذي الشروط بدون إشعار.',
        'نتعاون مع الجهات الرسمية إذا طلبت منا ذلك حسب الأنظمة.',
        'البلاغ نفسه ما يحذف الملف تلقائياً، عشان ما أحد يحذف ملفات غيره ببلاغ كاذب.',
      ],
    },
    {
      title: 'الخدمة كما هي',
      body: ['Dropcode مجاني ويُقدّم كما هو، بدون أي ضمان إنه يشتغل دايماً أو إن الملف يوصل. لا تعتمد عليه كنسخة احتياطية: الملفات تنحذف لحالها.'],
    },
    {
      title: 'التعديلات',
      body: ['ممكن نعدّل هذي الشروط. النسخة المنشورة هنا هي المعتمدة، وتاريخ آخر تعديل مكتوب فوق.'],
    },
  ],
}

const termsEn: LegalText = {
  title: 'Terms of use',
  updated: UPDATED,
  intro: 'By using Dropcode you agree to these terms. They are short, please read them.',
  sections: [
    {
      title: 'What Dropcode is',
      body: ['A free service to move a file from one device to another with a 5-character code. Files are temporary: they are deleted after the last download or when they expire, after 7 days at most.'],
    },
    {
      title: 'Not allowed',
      body: [
        'Do not upload or share any of the following:',
        '• Anything illegal in Saudi Arabia or in the country you are in.',
        '• Malware or viruses, or files meant to defraud people or steal their data.',
        '• Any content that exploits or abuses children. We report it to the authorities right away.',
        '• Files that infringe other people\'s rights, such as pirated software, books or films.',
        '• Other people\'s personal data without their consent, or threats, defamation or incitement.',
      ],
    },
    {
      title: 'Your responsibility',
      body: ['You are responsible for the files you upload and for who you give the code to. Only share the code with the people who should get the file.'],
    },
    {
      title: 'What we do about violations',
      body: [
        'Anyone can report a file on the "Report a file" page. We review reports as soon as we can and delete any file that breaks these terms without notice.',
        'We cooperate with the authorities when they ask us to, as the law requires.',
        'A report does not delete the file by itself, so nobody can delete other people\'s files with a false report.',
      ],
    },
    {
      title: 'As is',
      body: ['Dropcode is free and provided as is, with no guarantee that it is always available or that a file arrives. Do not use it as a backup: files delete themselves.'],
    },
    {
      title: 'Changes',
      body: ['We may change these terms. The version published here is the one that applies; the date of the last change is shown above.'],
    },
  ],
}

const privacyAr: LegalText = {
  title: 'الخصوصية',
  updated: UPDATED,
  intro: 'نجمع أقل شي ممكن، ونحذفه بأسرع وقت. هذا بالضبط وش يصير لبياناتك.',
  sections: [
    {
      title: 'ما فيه حسابات',
      body: ['ما نطلب اسم ولا إيميل ولا رقم جوال. ما نستخدم كوكيز إعلانات ولا أدوات تتبع.'],
    },
    {
      title: 'ملفك',
      body: [
        'الملف يتشفّر في جهازك قبل ما يطلع منه، ويوصلنا مشفّر. اسم الملف يتشفّر بعد.',
        'بكلمة مرور: مفتاح فك التشفير ما يطلع من جهازك أبداً، فما نقدر نفتح الملف.',
        'بدون كلمة مرور: المفتاح ينحفظ عندنا مع الملف، عشان أي أحد عنده الكود يقدر يفتحه. يعني تقنياً نقدر نفتحه. ما نفتح ملفات الناس، إلا لو جانا بلاغ عن ملف ونحتاج نتأكد منه، أو طلب رسمي من جهة مختصة.',
      ],
    },
    {
      title: 'وش نحفظ ولكم مدة',
      body: [
        'مع كل ملف: الملف المشفّر، حجمه، عدد التحميلات الباقية، وقت الانتهاء، وبصمة (hash) لكلمة المرور ولمفتاح المالك. ما نحفظ كلمة المرور نفسها.',
        'كله ينحذف بعد آخر تحميل أو لما تنتهي المدة، وأقصى شي ٧ أيام. وعندنا حذف احتياطي لأي ملف يبقى أكثر من ٨ أيام.',
      ],
    },
    {
      title: 'عنوان IP',
      body: ['نستخدم عنوان IP مؤقتاً عشان نحمي الخدمة من الإساءة، مثل تخمين الأكواد. يبقى في عدادات تنحذف لحالها خلال ساعة أو أقل، وما نكتبه في سجلاتنا.'],
    },
    {
      title: 'الإحصائيات',
      body: ['نعدّ أرقام إجمالية لكل يوم، مثل كم ملف انرفع وكم تحميل صار والحجم الكلي. ما فيها أكواد ولا أسماء ملفات ولا عناوين IP، فما تنربط بأي شخص. تنحذف لحالها بعد حوالي سنة.'],
    },
    {
      title: '"ملفاتي"',
      body: ['قائمة "ملفاتي" محفوظة في متصفحك بس. ما توصلنا، وتنمسح لو مسحت بيانات المتصفح.'],
    },
    {
      title: 'البلاغات',
      body: ['لو بلّغت عن ملف نحفظ الكود والسبب والتفاصيل، ووسيلة تواصل لو كتبتها. نحذف البلاغ بعد ما نراجعه. ونفس المعلومات توصلنا كتنبيه على تيليجرام عشان نراجع بسرعة.'],
    },
    {
      title: 'خدمات نعتمد عليها',
      body: ['Cloudflare: تخزين الملفات المشفّرة (R2) والتحقق إنك مو روبوت (Turnstile) واستضافة الموقع. Railway: استضافة الخادم وقاعدة البيانات المؤقتة. Telegram: تنبيهات البلاغات. هذي الشركات تشوف عنوان IP لما يوصلها طلبك، وتتعامل معه حسب سياسات الخصوصية حقتها.'],
    },
    {
      title: 'تواصل معنا',
      body: ['أي سؤال عن خصوصيتك، راسلنا على X: ‎@eemaddx'],
    },
  ],
}

const privacyEn: LegalText = {
  title: 'Privacy',
  updated: UPDATED,
  intro: 'We collect as little as possible and delete it as soon as we can. This is exactly what happens to your data.',
  sections: [
    {
      title: 'No accounts',
      body: ['We never ask for a name, e-mail or phone number. No advertising cookies, no trackers.'],
    },
    {
      title: 'Your file',
      body: [
        'The file is encrypted on your device before it leaves it, and reaches us encrypted. The file name is encrypted too.',
        'With a password: the decryption key never leaves your device, so we cannot open the file.',
        'Without a password: the key is stored with the file so anyone with the code can open it. That means we technically could. We do not open people\'s files, unless a file is reported and we need to check it, or the authorities make an official request.',
      ],
    },
    {
      title: 'What we keep and for how long',
      body: [
        'For each file: the encrypted file, its size, the downloads left, when it expires, and hashes of the password and the owner key. Never the password itself.',
        'All of it is deleted after the last download or when it expires, after 7 days at most. As a safety net, any file older than 8 days is deleted too.',
      ],
    },
    {
      title: 'IP address',
      body: ['We use your IP address briefly to protect the service from abuse, such as guessing codes. It lives in counters that delete themselves within an hour, and it is never written to our own logs.'],
    },
    {
      title: 'Statistics',
      body: ['We count daily totals, such as how many files were uploaded, how many downloads happened and the total size. They hold no codes, file names or IP addresses, so they cannot be tied to anyone. They delete themselves after about a year.'],
    },
    {
      title: '"My files"',
      body: ['The "My files" list is stored in your browser only. It never reaches us and is gone if you clear your browser data.'],
    },
    {
      title: 'Reports',
      body: ['If you report a file we keep the code, the reason, the details, and a way to reach you if you give one. We delete the report once it is reviewed. The same details reach us as a Telegram alert so we can act quickly.'],
    },
    {
      title: 'Services we rely on',
      body: ['Cloudflare: storage for the encrypted files (R2), the bot check (Turnstile) and website hosting. Railway: hosting for the server and the temporary database. Telegram: report alerts. These companies see your IP address when your request reaches them and handle it under their own privacy policies.'],
    },
    {
      title: 'Contact',
      body: ['Questions about your privacy? Message us on X: @eemaddx'],
    },
  ],
}

export const legalTexts: Record<LegalDoc, Record<Lang, LegalText>> = {
  terms: { ar: termsAr, en: termsEn },
  privacy: { ar: privacyAr, en: privacyEn },
}
