import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

export function QrCode({ value, alt, size = 160 }: { value: string; alt: string; size?: number }) {
  const [src, setSrc] = useState<string>()

  useEffect(() => {
    let active = true
    QRCode.toDataURL(value, { margin: 1, width: 200, color: { dark: '#17140f', light: '#ffffff' } })
      .then((url) => active && setSrc(url))
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [value])

  return src ? <img src={src} alt={alt} width={size} height={size} className="block" /> : null
}
