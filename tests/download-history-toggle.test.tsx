// @vitest-environment happy-dom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { createStore, Provider } from "jotai";
import type { PropsWithChildren } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { useSettings } from "@/hooks/atoms/useSettings";
import {
	useDownloadActivity,
	useDownloadActivityEvents,
} from "@/hooks/useDownloadActivity";
import {
	DOWNLOAD_HISTORY_KEY,
	readDownloadHistory,
} from "@/lib/download-history";
import { defaultSettings } from "@/types/settings";

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	localStorage.clear();
});

function mountDownloadActivity(store = createStore()) {
	return renderHook(
		() => {
			useDownloadActivityEvents();
			return { ...useDownloadActivity(), ...useSettings() };
		},
		{
			wrapper: ({ children }: PropsWithChildren) => (
				<Provider store={store}>{children}</Provider>
			),
		},
	);
}

it("does not restore cleared history after re-enabling it in the same session", async () => {
	let settings = {
		...defaultSettings,
		privacy: { ...defaultSettings.privacy, saveDownloadHistory: true },
	};
	localStorage.setItem("settings:migrated-to-electron-store", "true");
	vi.stubGlobal("settings", {
		getAll: async () => settings,
		subscribe: () => () => {},
		set: async (_path: string, value: boolean) => {
			settings = {
				...settings,
				privacy: { ...settings.privacy, saveDownloadHistory: value },
			};
			return settings;
		},
	});
	const handlers = new Map<string, (payload: unknown) => void>();
	vi.stubGlobal("events", {
		on: (name: string, handler: (payload: unknown) => void) => {
			handlers.set(name, handler);
			return () => handlers.delete(name);
		},
	});
	const savedIds = () =>
		readDownloadHistory(localStorage.getItem(DOWNLOAD_HISTORY_KEY)).map(
			({ id }) => id,
		);
	const store = createStore();
	const { result, unmount } = mountDownloadActivity(store);
	await waitFor(() => expect(result.current.isHydrated).toBe(true));
	const startedAt = new Date();
	act(() => {
		result.current.addEntry({
			id: "old",
			filename: "old.pdf",
			startedAt,
			status: "completed",
		});
		result.current.addEntry({
			id: "active",
			filename: "active.pdf",
			startedAt,
			status: "downloading",
		});
	});
	expect(savedIds()).toEqual(["old"]);

	await act(async () => {
		await result.current.setSetting("privacy.saveDownloadHistory", false);
	});
	expect(localStorage.getItem(DOWNLOAD_HISTORY_KEY)).toBeNull();
	act(() => {
		result.current.addEntry({
			id: "while-off",
			filename: "while-off.pdf",
			startedAt,
			status: "failed",
		});
		handlers.get("download:progress")?.({ id: "active", percent: 42 });
	});
	expect(
		result.current.entries.find(({ id }) => id === "active"),
	).toMatchObject({
		status: "downloading",
		progress: 42,
	});

	await act(async () => {
		await result.current.setSetting("privacy.saveDownloadHistory", true);
	});
	expect(savedIds()).toEqual([]);
	// Remount the drawer without restarting the renderer. Its session rows
	// are still present but must not be written back to storage.
	unmount();
	const remounted = mountDownloadActivity(store);
	expect(remounted.result.current.entries.some(({ id }) => id === "old")).toBe(
		true,
	);
	expect(savedIds()).toEqual([]);

	act(() => {
		handlers.get("download:complete")?.({ id: "active" });
		remounted.result.current.addEntry({
			id: "new",
			filename: "new.pdf",
			startedAt,
			status: "completed",
		});
	});
	expect(savedIds()).toEqual(["new", "active"]);

	remounted.unmount();
	const reloaded = mountDownloadActivity();
	await waitFor(() =>
		expect(reloaded.result.current.entries.map(({ id }) => id)).toEqual([
			"new",
			"active",
		]),
	);
});
