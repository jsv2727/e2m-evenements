import { NextResponse } from 'next/server';
import { ImportError, MAX_UPLOAD_BYTES, decodeText, extensionOf, readCsv, readXlsx } from '@/lib/file-import';

export const dynamic = 'force-dynamic';

const TOO_LARGE = `Fichier trop volumineux (maximum ${MAX_UPLOAD_BYTES / 1024 / 1024} Mo)`;

export async function POST(req: Request) {
  try {
    // Refus rapide avant de lire le corps, si la taille annoncée dépasse déjà la limite.
    const declared = Number(req.headers.get('content-length') || 0);
    if (declared > MAX_UPLOAD_BYTES + 64 * 1024) throw new ImportError(TOO_LARGE, 413);

    const formData = await req.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) throw new ImportError('Aucun fichier');
    if (file.size > MAX_UPLOAD_BYTES) throw new ImportError(TOO_LARGE, 413);

    const buffer = Buffer.from(await file.arrayBuffer());
    const filename = file.name;

    switch (extensionOf(filename)) {
      case 'pdf': {
        const pdfParseModule = await import('pdf-parse');
        const pdfParse = (pdfParseModule as any).default ?? pdfParseModule;
        const data = await pdfParse(buffer);
        return NextResponse.json({ type: 'text', text: data.text, filename });
      }
      case 'docx': {
        const mammoth = await import('mammoth');
        const result = await mammoth.extractRawText({ buffer });
        return NextResponse.json({ type: 'text', text: result.value, filename });
      }
      case 'xlsx':
        return NextResponse.json(await readXlsx(buffer, filename));
      case 'csv':
        return NextResponse.json(readCsv(buffer, filename));
      case 'txt':
        return NextResponse.json({ type: 'text', text: decodeText(buffer), filename });
      case 'doc':
        throw new ImportError('Ancien format Word (.doc) non pris en charge : enregistrez le fichier en .docx dans Word, puis importez-le.');
      case 'xls':
        throw new ImportError('Ancien format Excel (.xls) non pris en charge : enregistrez le fichier en .xlsx ou .csv dans Excel, puis importez-le.');
      default:
        throw new ImportError('Format non supporté (PDF, Word .docx, Excel .xlsx, CSV ou texte)');
    }
  } catch (err) {
    if (err instanceof ImportError) return NextResponse.json({ error: err.message }, { status: err.status });
    console.error('Import de fichier', err);
    return NextResponse.json({ error: 'Impossible de lire ce fichier' }, { status: 500 });
  }
}
