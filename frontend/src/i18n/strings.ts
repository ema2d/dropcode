import type { ErrorCode } from '../lib/api'

export type Lang = 'ar' | 'en'

const en = {
  appTagline: 'Send a file to any device with a 5-character code.',
  tabSend: 'Send',
  tabReceive: 'Receive',
  language: 'العربية',

  dropTitle: 'Drop a file here or tap to choose',
  dropHint: 'Up to 30 MB. Encrypted in your browser before upload.',
  fileTooBig: 'The file is larger than 30 MB.',
  emptyFile: 'The file is empty.',
  change: 'Change',
  advanced: 'More options',
  downloads: 'Downloads allowed',
  expiry: 'Expires after',
  expiry10m: '10 minutes',
  expiry1h: '1 hour',
  expiry24h: '24 hours',
  expiry7d: '7 days',
  password: 'Password (optional)',
  passwordHint: 'With a password the file is end-to-end encrypted: only people who know it can open it.',
  noPasswordNote: 'Without a password, anyone with the code can download the file.',
  send: 'Upload',
  encrypting: 'Encrypting…',
  uploading: 'Uploading…',
  finishing: 'Finishing…',
  yourCode: 'Your code',
  copy: 'Copy',
  copied: 'Copied!',
  copyLink: 'Copy link',
  expiresAt: 'Expires',
  downloadsLeft: 'Downloads left',
  sendAnother: 'Send another file',
  qrAlt: 'QR code for the download link',

  enterCode: 'Enter the code',
  codeDigit: 'Character',
  lookingUp: 'Looking up…',
  fileReady: 'A file is waiting for you',
  size: 'Size',
  protectedFile: 'This file is password-protected.',
  enterPassword: 'Password',
  download: 'Download',
  decrypting: 'Decrypting…',
  downloading: 'Downloading…',
  downloaded: 'Downloaded',
  usesDownload: 'Downloading uses one of the allowed downloads.',
  receiveAnother: 'Enter another code',
  verifyHuman: 'Please confirm you are human to continue.',
  decryptFailed: 'Could not decrypt the file.',
} as const

export type Key = keyof typeof en

const ar: Record<Key, string> = {
  appTagline: 'أرسل ملف لأي جهاز بكود من ٥ خانات.',
  tabSend: 'إرسال',
  tabReceive: 'استلام',
  language: 'English',

  dropTitle: 'اسحب الملف هنا أو اضغط للاختيار',
  dropHint: 'حتى ٣٠ ميجابايت. يتشفّر في متصفحك قبل الرفع.',
  fileTooBig: 'حجم الملف أكبر من ٣٠ ميجابايت.',
  emptyFile: 'الملف فاضي.',
  change: 'تغيير',
  advanced: 'خيارات إضافية',
  downloads: 'عدد مرات التحميل',
  expiry: 'ينتهي بعد',
  expiry10m: '١٠ دقايق',
  expiry1h: 'ساعة',
  expiry24h: '٢٤ ساعة',
  expiry7d: '٧ أيام',
  password: 'كلمة مرور (اختياري)',
  passwordHint: 'مع كلمة المرور يكون التشفير من طرف لطرف: ما يقدر يفتح الملف إلا اللي يعرفها.',
  noPasswordNote: 'بدون كلمة مرور، أي أحد معه الكود يقدر ينزّل الملف.',
  send: 'رفع',
  encrypting: 'جاري التشفير…',
  uploading: 'جاري الرفع…',
  finishing: 'جاري الإنهاء…',
  yourCode: 'الكود حقك',
  copy: 'نسخ',
  copied: 'تم النسخ!',
  copyLink: 'نسخ الرابط',
  expiresAt: 'ينتهي',
  downloadsLeft: 'التحميلات الباقية',
  sendAnother: 'أرسل ملف ثاني',
  qrAlt: 'رمز QR لرابط التحميل',

  enterCode: 'اكتب الكود',
  codeDigit: 'خانة',
  lookingUp: 'جاري البحث…',
  fileReady: 'فيه ملف ينتظرك',
  size: 'الحجم',
  protectedFile: 'هذا الملف محمي بكلمة مرور.',
  enterPassword: 'كلمة المرور',
  download: 'تحميل',
  decrypting: 'جاري فك التشفير…',
  downloading: 'جاري التحميل…',
  downloaded: 'تم التحميل',
  usesDownload: 'التحميل يستهلك مرة من المرات المسموحة.',
  receiveAnother: 'اكتب كود ثاني',
  verifyHuman: 'تأكد إنك إنسان عشان تكمل.',
  decryptFailed: 'ما قدرنا نفك تشفير الملف.',
}

const errorsEn: Record<ErrorCode, string> = {
  SHARE_NOT_FOUND: 'No file found for this code, or it has expired.',
  INVALID_REQUEST: 'Something about the request was not valid.',
  WRONG_PASSWORD: 'Wrong password.',
  UPLOAD_NOT_FINISHED: 'The upload has not finished.',
  TRY_AGAIN: 'Please try again.',
  RATE_LIMITED: 'Too many attempts. Try again in {s} seconds.',
  CAPTCHA_REQUIRED: 'Please confirm you are human.',
  INTERNAL_ERROR: 'Something went wrong on our side. Please try again.',
  NETWORK: 'Connection problem. Check your internet and try again.',
  UNKNOWN: 'Something went wrong. Please try again.',
}

const errorsAr: Record<ErrorCode, string> = {
  SHARE_NOT_FOUND: 'ما فيه ملف بهذا الكود، أو انتهت صلاحيته.',
  INVALID_REQUEST: 'فيه شي غلط في الطلب.',
  WRONG_PASSWORD: 'كلمة المرور غلط.',
  UPLOAD_NOT_FINISHED: 'الرفع ما خلص.',
  TRY_AGAIN: 'حاول مرة ثانية.',
  RATE_LIMITED: 'محاولات كثيرة. حاول بعد {s} ثانية.',
  CAPTCHA_REQUIRED: 'تأكد إنك إنسان.',
  INTERNAL_ERROR: 'صار خطأ عندنا. حاول مرة ثانية.',
  NETWORK: 'مشكلة في الاتصال. تأكد من النت وحاول مرة ثانية.',
  UNKNOWN: 'صار خطأ. حاول مرة ثانية.',
}

export const dictionaries: Record<Lang, Record<Key, string>> = { en, ar }
/** Label before the request id on unexpected errors, e.g. "Ref: 3f2c9a1b". */
export const referenceLabel: Record<Lang, string> = { en: 'Ref', ar: 'المرجع' }

export const errorMessages: Record<Lang, Record<ErrorCode, string>> = { en: errorsEn, ar: errorsAr }
