import {
  Merge,
  Split,
  Minimize2,
  LayoutGrid,
  FileImage,
  Images,
  RotateCw,
  Crop,
  FileSearch,
  ScanLine,
  FileMinus2,
  ImageDown,
  Scaling,
  RefreshCw,
  ShieldCheck,
  FileOutput,
  CopyPlus,
  ImageOff,
  type LucideIcon,
} from 'lucide-react'
export type ToolDefinition = {
  id: string
  title: string
  description: string
  icon: LucideIcon
  category: 'PDF' | 'Images'
  tags: string
}
const tool = (
  id: string,
  title: string,
  description: string,
  icon: LucideIcon,
  tags: string,
  category: 'PDF' | 'Images' = 'PDF',
): ToolDefinition => ({ id, title, description, icon, tags, category })
export const tools = [
  tool(
    'merge',
    'Merge PDF',
    'Combine files into one PDF',
    Merge,
    'join combine attachments application submit together',
  ),
  tool('split', 'Split PDF', 'Separate a PDF into parts', Split, 'separate divide ranges pages'),
  tool(
    'compress',
    'Compress PDF',
    'Reduce file size to a target',
    Minimize2,
    'email small shrink optimize reduce size megabytes limit',
  ),
  tool(
    'organize',
    'Organize PDF',
    'Reorder, rotate or delete pages',
    LayoutGrid,
    'arrange move sort duplicate insert pages',
  ),
  tool(
    'image-pdf',
    'Images to PDF',
    'Turn photos into a document',
    Images,
    'pictures jpg png jpeg webp scans combine document',
    'Images',
  ),
  tool(
    'pdf-image',
    'PDF to images',
    'Save pages as JPG, PNG or WebP',
    FileImage,
    'export convert picture jpeg',
  ),
  tool(
    'extract',
    'Extract pages',
    'Keep only the pages you need',
    FileOutput,
    'select range split save',
  ),
  tool(
    'rotate',
    'Rotate PDF',
    'Turn pages in any direction',
    RotateCw,
    'flip orientation landscape sideways',
  ),
  tool(
    'resize-image',
    'Resize images',
    'Set a maximum width or height',
    Scaling,
    'dimensions scale photos pixels resolution',
    'Images',
  ),
  tool(
    'compress-image',
    'Compress images',
    'Make photos smaller for sharing',
    ImageDown,
    'small email optimize target jpg',
    'Images',
  ),
  tool(
    'convert-image',
    'Convert images',
    'Switch between JPG, PNG and WebP',
    RefreshCw,
    'format photo jpeg',
    'Images',
  ),
  tool('crop', 'Crop pages', 'Trim PDF or image margins', Crop, 'borders crop image edges'),
  tool(
    'inspect',
    'Inspect PDF',
    'Check metadata, text and sizes',
    FileSearch,
    'review health author properties information privacy',
  ),
  tool(
    'metadata',
    'Remove PDF metadata',
    'Clear document properties',
    ShieldCheck,
    'privacy personal author information clean',
  ),
  tool(
    'paper',
    'Resize PDF',
    'Fit pages to A4 or Letter',
    ScanLine,
    'paper size print printing normalize',
  ),
  tool('delete', 'Delete pages', 'Remove unwanted pages', FileMinus2, 'discard remove blank'),
  tool(
    'duplicate',
    'Duplicate pages',
    'Make copies within a PDF',
    CopyPlus,
    'repeat clone page',
  ),
  tool(
    'clean-image',
    'Remove image metadata',
    'Re-encode to clear camera details',
    ImageOff,
    'exif gps camera privacy location personal',
    'Images',
  ),
]
export const matchTools = (query: string) =>
  tools.filter((t) => {
    const text = [t.title, t.description, t.tags, t.category].join(' ').toLowerCase()
    return query
      .toLowerCase()
      .split(/\s+/)
      .filter(
        (w) =>
          w &&
          ![
            'a',
            'my',
            'i',
            'want',
            'is',
            'it',
            'an',
            'the',
            'for',
            'this',
            'enough',
            'make',
            'to',
            'these',
            'into',
            'me',
            'from',
            'of',
            'as',
            'than',
            'and',
          ].includes(w),
      )
      .every((w) => text.includes(w.replace(/s$/, '')))
  })
export const byId = (id: string) => tools.find((t) => t.id === id)
