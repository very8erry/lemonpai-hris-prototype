import { forwardRef, useImperativeHandle, useRef } from 'react'
import { serializeLiveIframeHtml } from './nhisOfficialRenderer'

export interface NhisOfficialFormFrameHandle {
  print: () => void
  downloadHtml: (filename: string) => void
  captureLiveHtml: () => string
}

export const NhisOfficialFormFrame = forwardRef<
  NhisOfficialFormFrameHandle,
  {
    title: string
    html: string
    height?: number
  }
>(function NhisOfficialFormFrame({ title, html, height = 780 }, ref) {
  const iframeRef = useRef<HTMLIFrameElement>(null)

  const captureLiveHtml = () => {
    const doc = iframeRef.current?.contentDocument
    if (doc) return serializeLiveIframeHtml(doc, title)
    return html
  }

  useImperativeHandle(ref, () => ({
    print: () => {
      const win = iframeRef.current?.contentWindow
      if (win) {
        win.focus()
        win.print()
      }
    },
    downloadHtml: (filename: string) => {
      const liveHtml = captureLiveHtml()
      const blob = new Blob([liveHtml], { type: 'text/html;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    },
    captureLiveHtml,
  }))

  return (
    <div className="nhisOfficialFrameWrap">
      <iframe
        ref={iframeRef}
        title={title}
        srcDoc={html}
        className="nhisOfficialFrame"
        style={{ height }}
      />
    </div>
  )
})
