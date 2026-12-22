import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import type { ExportContext, ExportAllContext, ExportFormat } from '@features/timesheets/exportShifts';
import { exportShifts, exportAllShifts } from '@features/timesheets/exportShifts';
import { downloadBlob, safeFileStem } from './files';

/** Closing the share sheet rejects with "Share canceled" — that's the user's choice, not a failure. */
export const isShareCancel = (err: unknown) => /cancel/i.test(String((err as { message?: unknown } | null)?.message ?? err));

/**
 * Native-friendly export + share.
 *   - Web: the export functions download the file directly (browser).
 *   - Capacitor native: a browser download doesn't work inside the WebView, so
 *     we generate the data, write it to the cache directory and open the native
 *     share sheet — for every format (PDF / CSV / Excel) and for both the
 *     single-member and all-members documents.
 */

const EXT: Record<ExportFormat, string> = { pdf: 'pdf', csv: 'csv', excel: 'xlsx' };


/** Write the generated file to the cache dir and open the share sheet.
 *  Exported for other exporters (e.g. the schedule) to reuse. */
export async function shareNative(
    format: ExportFormat,
    stem: string,
    title: string,
    data: { base64?: string; text?: string } | void,
): Promise<boolean> {
    if (!data || (data.base64 == null && data.text == null)) return false;
    const fileName = `${safeFileStem(stem)}.${EXT[format]}`;
    try {
        const res =
            data.text != null
                ? await Filesystem.writeFile({ path: fileName, data: data.text, directory: Directory.Cache, encoding: Encoding.UTF8 })
                : await Filesystem.writeFile({ path: fileName, data: data.base64!, directory: Directory.Cache });
        await Share.share({ title, url: res.uri, dialogTitle: title });
        return true;
    } catch (err) {
        if (isShareCancel(err)) return true; // the user closed the sheet: done, no fallback
        console.error('Native share failed', err);
        return false;
    }
}

/** Single-member timesheet. */
export async function shareOrExport(context: ExportContext, format: ExportFormat): Promise<void> {
    if (!Capacitor.isNativePlatform()) {
        await exportShifts(format, context);
        return;
    }
    const data = await exportShifts(format, context, { returnData: true });
    const title = `${context.employeeName} — ${context.periodLabel}`;
    const ok = await shareNative(format, `${context.employeeName}_${context.periodLabel}`, title, data);
    if (!ok) await exportShifts(format, context); // last-resort download
}

/** All-members timesheet (one document for the whole team / period). */
export async function shareOrExportAll(context: ExportAllContext, format: ExportFormat): Promise<void> {
    if (!Capacitor.isNativePlatform()) {
        await exportAllShifts(format, context);
        return;
    }
    const data = await exportAllShifts(format, context, { returnData: true });
    const title = `${context.labels.teamTitle} — ${context.periodLabel}`;
    const ok = await shareNative(format, `Timesheets_${context.periodLabel}`, title, data);
    if (!ok) await exportAllShifts(format, context);
}

/**
 * Any generated file (e.g. the payroll export: XLSX / CSV / XML): a browser
 * download on the web, the native share sheet inside the app.
 */
export async function saveOrShareFile(file: { fileName: string; mime: string; text?: string; base64?: string }, title: string): Promise<void> {
    if (Capacitor.isNativePlatform()) {
        try {
            const res =
                file.text != null
                    ? await Filesystem.writeFile({ path: file.fileName, data: file.text, directory: Directory.Cache, encoding: Encoding.UTF8 })
                    : await Filesystem.writeFile({ path: file.fileName, data: file.base64 ?? '', directory: Directory.Cache });
            await Share.share({ title, url: res.uri, dialogTitle: title });
            return;
        } catch (err) {
            if (isShareCancel(err)) return;
            console.error('Native share failed', err);
        }
    }
    const blob =
        file.text != null
            ? new Blob([file.text], { type: file.mime })
            : new Blob([Uint8Array.from(atob(file.base64 ?? ''), (c) => c.charCodeAt(0))], { type: file.mime });
    downloadBlob(blob, file.fileName);
}
