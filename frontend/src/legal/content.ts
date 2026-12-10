import type { Lang } from '../i18n/strings'

export type LegalDoc = 'terms' | 'privacy' | 'security'

export type LegalSection = { title: string; body: string[] }
export type LegalText = { title: string; updated: string; intro: string; sections: LegalSection[] }

/** Shown as "Last updated". Change it whenever the text changes. */
const UPDATED = '2026-12-10'

/* ------------------------------------------------------------------ Terms of use */

const termsAr: LegalText = {
  title: 'شروط الاستخدام',
  updated: UPDATED,
  intro: 'باستخدامك خدمة Dropcode فإنك توافق على الشروط التالية.',
  sections: [
    {
      title: 'ما هي الخدمة؟',
      body: ['خدمة مجانية لنقل الملفات مؤقتًا بين الأجهزة برمز من خمس خانات، دون إنشاء حساب. وتُحذف الملفات تلقائيًا بعد انتهاء مدتها أو آخر تنزيل مسموح به.'],
    },
    {
      title: 'ما الذي يُمنع مشاركته؟',
      body: ['كل محتوى مخالف للأنظمة في المملكة العربية السعودية أو في بلدك، ومن ذلك: البرمجيات الضارة، والاحتيال، والمحتوى المسيء للأطفال، وانتهاك حقوق الغير، ونشر بياناتهم الشخصية دون إذن.'],
    },
    {
      title: 'من المسؤول عن الملفات؟',
      body: ['المستخدم وحده مسؤول عن الملفات التي يرفعها وعن الأشخاص الذين يشاركهم الرمز.'],
    },
    {
      title: 'ما الإجراءات التي قد نتخذها؟',
      body: ['يحق لنا حذف أي ملف مخالف أو تقييد الوصول إلى الخدمة دون إشعار، والتعاون مع الجهات المختصة عند طلبها وفق الأنظمة.'],
    },
    {
      title: 'هل الخدمة مضمونة؟',
      body: ['تُقدَّم الخدمة كما هي دون ضمان، ولا تُستخدم لحفظ الملفات. وتخضع هذه الشروط لأنظمة المملكة العربية السعودية، ويجوز لنا تعديلها ويسري التعديل من تاريخ نشره.'],
    },
  ],
}

const termsEn: LegalText = {
  title: 'Terms of use',
  updated: UPDATED,
  intro: 'By using Dropcode you agree to the following terms.',
  sections: [
    {
      title: 'What is the service?',
      body: ['A free service for temporarily moving files between devices with a five-character code, without an account. Files are deleted automatically when their period ends or after the last permitted download.'],
    },
    {
      title: 'What may not be shared?',
      body: ['Any content that is unlawful in the Kingdom of Saudi Arabia or in your country, including malware, fraud, content that abuses children, content that infringes the rights of others, and other people\'s personal data shared without their consent.'],
    },
    {
      title: 'Who is responsible for the files?',
      body: ['You alone are responsible for the files you upload and for the people you share the code with.'],
    },
    {
      title: 'What action may we take?',
      body: ['We may delete any file that breaches these terms or restrict access to the service without notice, and cooperate with the competent authorities upon a lawful request.'],
    },
    {
      title: 'Is the service guaranteed?',
      body: ['The service is provided as is, without warranty, and is not meant for storing files. These terms are governed by the laws of the Kingdom of Saudi Arabia; we may amend them, and amendments take effect when published.'],
    },
  ],
}

/* ------------------------------------------------------------------ Privacy policy */

const privacyAr: LegalText = {
  title: 'سياسة الخصوصية',
  updated: UPDATED,
  intro: 'نوضح هنا باختصار البيانات التي نعالجها وكيف نتعامل معها.',
  sections: [
    {
      title: 'هل نطّلع على ملفاتك؟',
      body: ['يُشفَّر الملف واسمه في جهازك قبل إرسالهما. ولا يمكننا فتح الملفات المحمية بكلمة مرور، ولا نطّلع على غيرها إلا للتحقق من بلاغ أو تنفيذًا لطلب رسمي.'],
    },
    {
      title: 'ما البيانات التي نجمعها؟',
      body: [
        'لا نطلب اسمًا أو بريدًا إلكترونيًا. ونسجّل لكل عملية رفع أو تنزيل أو حذف أو بلاغ: وقتها، وعنوان IP، والدولة التقريبية، ونوع الجهاز والمتصفح، إضافة إلى حجم الملف ومدته وعدد تنزيلاته.',
        'ونستخدم إحصاءات زيارات مجمّعة لا تعتمد على ملفات تعريف الارتباط ولا تتعرّف على هويتك، مثل عدد الزيارات والصفحات ومصدر الزيارة ونوع الجهاز، لنعرف كيف يُستخدم الموقع ونحسّنه.',
      ],
    },
    {
      title: 'لماذا نجمعها، وكم نحتفظ بها؟',
      body: ['لتشغيل الخدمة وحمايتها من الإساءة والوفاء بالالتزامات النظامية. وتُحذف الملفات تلقائيًا بانتهاء مدتها، ويُحتفظ بسجل العمليات لأغراض الأمان والامتثال.'],
    },
    {
      title: 'هل نشاركها مع أحد؟',
      body: ['لا نبيع البيانات ولا نستخدمها للإعلان، ولا نفصح عنها إلا للجهات المختصة عند طلبها وفق الأنظمة. ولا نستخدم ملفات تعريف ارتباط للتتبّع.'],
    },
    {
      title: 'ما حقوقك؟',
      body: ['يحق لك طلب الاطلاع على بياناتك أو تصحيحها أو حذفها ما لم يتعارض ذلك مع التزام نظامي، عبر حساب X ‎@eemaddx.'],
    },
  ],
}

const privacyEn: LegalText = {
  title: 'Privacy policy',
  updated: UPDATED,
  intro: 'A short explanation of the data we process and how we handle it.',
  sections: [
    {
      title: 'Do we see your files?',
      body: ['Your file and its name are encrypted on your device before they are sent. We cannot open password-protected files, and we access other files only to verify a report or to comply with an official request.'],
    },
    {
      title: 'What data do we collect?',
      body: [
        'We never ask for your name or e-mail. For every upload, download, deletion or report we record the time, the IP address, the approximate country and the device and browser type, together with the file\'s size, period and number of downloads.',
        'We also use aggregated visit statistics that use no cookies and do not identify you, such as the number of visits, pages, where visits come from and the device type, to understand how the site is used and improve it.',
      ],
    },
    {
      title: 'Why, and for how long?',
      body: ['To run the service, protect it from abuse and meet legal obligations. Files are deleted automatically when their period ends; activity records are kept for security and legal compliance.'],
    },
    {
      title: 'Do we share it?',
      body: ['We do not sell data or use it for advertising, and disclose it only to the competent authorities upon a lawful request. We use no tracking cookies.'],
    },
    {
      title: 'What are your rights?',
      body: ['You may ask to access, correct or delete your data unless a legal obligation requires us to keep it, through the X account @eemaddx.'],
    },
  ],
}

/* ------------------------------------------------------------------ Security */

const securityAr: LegalText = {
  title: 'الأمان',
  updated: UPDATED,
  intro: 'كيف نحمي ملفاتك، باختصار.',
  sections: [
    {
      title: 'هل ملفاتي مشفّرة؟',
      body: ['نعم. يُشفَّر الملف في جهازك قبل رفعه ويُفك تشفيره في جهاز المستلم. وعند استخدام كلمة مرور لا يملك أحد غيرك وغير المستلم القدرة على فتحه، بما في ذلك نحن.'],
    },
    {
      title: 'متى تُحذف ملفاتي؟',
      body: ['تلقائيًا بعد آخر تنزيل مسموح به أو عند انتهاء المدة التي اخترتها، ويمكنك حذفها قبل ذلك من «ملفاتي».'],
    },
    {
      title: 'كيف نحمي الخدمة؟',
      body: ['نحدّ من المحاولات المتكررة ونطلب التحقق عند رصد سلوك آلي، ولا نكشف ما إذا كان أي رمز مستخدمًا.'],
    },
    {
      title: 'وجدت ثغرة أمنية؟',
      body: ['نرجو إبلاغنا عبر حساب X ‎@eemaddx قبل الإفصاح عنها، وسنتعامل معها بأولوية.'],
    },
  ],
}

const securityEn: LegalText = {
  title: 'Security',
  updated: UPDATED,
  intro: 'How we protect your files, in short.',
  sections: [
    {
      title: 'Are my files encrypted?',
      body: ['Yes. A file is encrypted on your device before upload and decrypted on the recipient\'s device. With a password, no one but you and the recipient can open it, including us.'],
    },
    {
      title: 'When are my files deleted?',
      body: ['Automatically after the last permitted download or when the period you chose ends; you can delete them earlier from "My files".'],
    },
    {
      title: 'How do we protect the service?',
      body: ['We limit repeated attempts, ask for a human check when we detect automated behaviour, and never reveal whether a code is in use.'],
    },
    {
      title: 'Found a vulnerability?',
      body: ['Please report it to the X account @eemaddx before disclosing it; we will treat it as a priority.'],
    },
  ],
}

export const legalTexts: Record<LegalDoc, Record<Lang, LegalText>> = {
  terms: { ar: termsAr, en: termsEn },
  privacy: { ar: privacyAr, en: privacyEn },
  security: { ar: securityAr, en: securityEn },
}
