import { ChevronDown } from 'lucide-react'

const questions = [
  {
    question: 'Is FileKit free?',
    answer: 'Yes. FileKit provides free, open-source PDF and image tools without an account, subscription or advertising.',
  },
  {
    question: 'Are my files uploaded?',
    answer: 'No. FileKit processes your documents on this device. The site downloads application assets, but does not send your documents to a remote conversion service. Open files and editing history are held in the current tab until you clear or reload it.',
  },
  {
    question: 'What files can I use?',
    answer: 'PDF and still JPEG, PNG and WebP images. Encrypted PDFs need an unencrypted copy. Office document conversion, OCR and editing existing PDF text are not currently supported.',
  },
  {
    question: 'Can I use FileKit offline?',
    answer: 'Yes, once the browser has cached the required application assets. Look for Ready offline in the footer before disconnecting. Storage limits and browser settings may affect availability. Installation is optional.',
  },
  {
    question: 'Will compression always reach my target file size?',
    answer: 'No. The result depends on the source document and quality settings. Check the actual output size and inspect the exported file. If it is still too large, try a different setting or split the document. A ZIP containing multiple files can exceed the individual file limit.',
  },
  {
    question: 'Can I permanently redact or sanitize a document?',
    answer: 'No. Cropping and metadata removal do not guarantee removal of all hidden or identifying content. Do not use FileKit as a verified redaction or sanitization tool. Review exported files before sharing.',
  },
  {
    question: 'Will my work and appearance settings be saved?',
    answer: 'Download any outputs you want to keep before closing or reloading the tab. Favorites, appearance settings and saved workflows can persist locally when browser storage is available. Clearing site data removes those preferences.',
  },
]

export function FAQ() {
  return (
    <div className="faq-list">
      {questions.map(({ question, answer }) => (
        <details key={question}>
          <summary>{question}<ChevronDown size={16} aria-hidden="true" /></summary>
          <p>{answer}</p>
        </details>
      ))}
      <details>
        <summary>How do I report a problem or suggest a feature?<ChevronDown size={16} aria-hidden="true" /></summary>
        <p>FileKit is a product by Holf Services. <a href="https://holf.services/en/contact/" target="_blank" rel="noreferrer">Get in touch</a> or email <a href="mailto:info@holf.services?subject=FileKit%20feedback">info@holf.services</a>. Describe the task, browser and issue; avoid sending sensitive documents or personal information.</p>
      </details>
    </div>
  )
}
