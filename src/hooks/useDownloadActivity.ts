import { atom, useAtom, useStore } from "jotai";
import { useCallback, useEffect, useState } from "react";
import {
	type DownloadActivityEntry,
	downloadActivityAtom,
} from "@/atoms/download-activity";
import { useSettings } from "@/hooks/atoms/useSettings";
import {
	DOWNLOAD_HISTORY_KEY,
	DOWNLOAD_HISTORY_LIMIT,
	readDownloadHistory,
	serializeDownloadHistory,
} from "@/lib/download-history";

const MAX_ENTRIES = DOWNLOAD_HISTORY_LIMIT;
// null means history was disabled in this session. Keep the exclusion set in
// the store so remounting the download drawer cannot restore cleared entries.
const historyExcludedIdsAtom = atom<ReadonlySet<string> | null>(
	new Set<string>(),
);

export function useDownloadActivity() {
	const [entries, setEntries] = useAtom(downloadActivityAtom);

	const addEntry = useCallback(
		(entry: DownloadActivityEntry) => {
			setEntries((current) => [entry, ...current].slice(0, MAX_ENTRIES));
		},
		[setEntries],
	);

	const updateEntry = useCallback(
		(id: string, patch: Partial<DownloadActivityEntry>) => {
			setEntries((current) =>
				current.map((entry) =>
					entry.id === id ? { ...entry, ...patch } : entry,
				),
			);
		},
		[setEntries],
	);

	const clearFinished = useCallback(() => {
		setEntries((current) =>
			current.filter((entry) => entry.status === "downloading"),
		);
	}, [setEntries]);

	const dismissEntry = useCallback(
		(id: string) => {
			setEntries((current) => current.filter((entry) => entry.id !== id));
		},
		[setEntries],
	);

	return { entries, addEntry, updateEntry, clearFinished, dismissEntry };
}

export function useDownloadActivityEvents() {
	const store = useStore();
	const [entries, setEntries] = useAtom(downloadActivityAtom);
	const { settings, isHydrated } = useSettings();
	const [loaded, setLoaded] = useState(false);

	useEffect(() => {
		if (!isHydrated) return;
		if (!settings.privacy.saveDownloadHistory) {
			try {
				localStorage.removeItem(DOWNLOAD_HISTORY_KEY);
			} catch {
				/* Storage is optional. */
			}
			store.set(historyExcludedIdsAtom, null);
			setLoaded(false);
			return;
		}
		if (loaded) return;
		if (store.get(historyExcludedIdsAtom) === null) {
			// Finished rows can stay visible in this session, but don't backfill
			// them into saved history. Active downloads can still finish and save.
			const finishedIds = store
				.get(downloadActivityAtom)
				.filter((entry) => entry.status !== "downloading")
				.map((entry) => entry.id);
			store.set(historyExcludedIdsAtom, new Set(finishedIds));
			setLoaded(true);
			return;
		}
		try {
			const saved = readDownloadHistory(
				localStorage.getItem(DOWNLOAD_HISTORY_KEY),
			);
			setEntries((current) =>
				[
					...current,
					...saved.filter(
						(entry) => !current.some((item) => item.id === entry.id),
					),
				].slice(0, MAX_ENTRIES),
			);
		} catch {
			/* Storage is optional. */
		}
		setLoaded(true);
	}, [
		isHydrated,
		settings.privacy.saveDownloadHistory,
		setEntries,
		loaded,
		store,
	]);

	useEffect(() => {
		if (!isHydrated || !settings.privacy.saveDownloadHistory || !loaded) return;
		try {
			const excludedIds = store.get(historyExcludedIdsAtom);
			if (excludedIds === null) return;
			localStorage.setItem(
				DOWNLOAD_HISTORY_KEY,
				serializeDownloadHistory(
					entries.filter((entry) => !excludedIds.has(entry.id)),
				),
			);
		} catch {
			/* Storage may be full or unavailable; downloads continue normally. */
		}
	}, [
		entries,
		isHydrated,
		settings.privacy.saveDownloadHistory,
		loaded,
		store,
	]);

	useEffect(() => {
		const onProgress = (payload?: { id?: string; percent?: number }) => {
			if (!payload?.id) return;
			setEntries((current) =>
				current.map((entry) =>
					entry.id === payload.id
						? { ...entry, progress: payload.percent ?? entry.progress }
						: entry,
				),
			);
		};
		const onComplete = (payload?: {
			id?: string;
			path?: string;
			filename?: string;
			size?: number;
		}) => {
			if (!payload?.id) return;
			setEntries((current) =>
				current.map((entry) =>
					entry.id === payload.id
						? {
								...entry,
								status: "completed",
								progress: 100,
								path: payload.path ?? entry.path,
								filename: payload.filename ?? entry.filename,
								size: payload.size ?? entry.size,
							}
						: entry,
				),
			);
		};
		const onError = (payload?: { id?: string; error?: string } | string) => {
			const id = typeof payload === "object" ? payload.id : undefined;
			if (!id) return;
			setEntries((current) =>
				current.map((entry) =>
					entry.id === id
						? {
								...entry,
								status: "failed",
								error:
									typeof payload === "object"
										? payload.error
										: "Download failed",
							}
						: entry,
				),
			);
		};

		const offs = [
			window.events.on("download:progress", onProgress),
			window.events.on("download:complete", onComplete),
			window.events.on("download:error", onError),
		];
		return () => {
			for (const off of offs) off();
		};
	}, [setEntries]);
}
