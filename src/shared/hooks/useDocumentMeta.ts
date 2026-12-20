import { useEffect } from 'react';

/** Per-language <title> + meta description while a public page is on screen; restored on leave. */
export function useDocumentMeta(title: string, description: string) {
    useEffect(() => {
        const meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
        const prev = { title: document.title, description: meta?.content };
        document.title = title;
        if (meta) meta.content = description;
        return () => {
            document.title = prev.title;
            if (meta && prev.description !== undefined) meta.content = prev.description;
        };
    }, [title, description]);
}
