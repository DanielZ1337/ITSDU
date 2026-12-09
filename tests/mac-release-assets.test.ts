import { readFileSync } from "node:fs";
import path from "node:path";
import { MacUpdater } from "electron-updater/out/MacUpdater.js";
import { findFile } from "electron-updater/out/providers/Provider.js";
import type { ResolvedUpdateFileInfo } from "electron-updater/out/types.js";
import JSON5 from "json5";
import { afterEach, describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "..");
const config = JSON5.parse(
	readFileSync(path.join(root, "electron-builder.json5"), "utf8"),
);

type MacTarget = { target: string; arch: string[] };
const macTargets: MacTarget[] = config.mac.target;
const VERSION = "9.9.9";

function artifactName(arch: string, ext: string): string {
	return (config.mac.artifactName as string)
		.replace("${productName}", config.productName)
		.replace("${version}", VERSION)
		.replace("${arch}", arch)
		.replace("${ext}", ext);
}

const installers = macTargets
	.filter((t) => t.target === "dmg" || t.target === "pkg")
	.flatMap((t) => t.arch.map((arch) => artifactName(arch, t.target)));
const updateZips = macTargets
	.filter((t) => t.target === "zip")
	.flatMap((t) => t.arch.map((arch) => artifactName(arch, "zip")));

// Same shape and order as the latest-mac.yml electron-builder writes: zips first, then the dmg.
// (pkg files never appear in latest-mac.yml.)
const latestMacFiles: ResolvedUpdateFileInfo[] = [
	...updateZips,
	...installers.filter((n) => n.endsWith(".dmg")),
].map((name) => ({
	url: new URL(
		`https://github.com/DanielZ1337/ITSDU/releases/download/v${VERSION}/${name}`,
	),
	info: { url: name, sha512: "" },
}));

// filterFilesForArch is protected; a subclass is the typed way to reach the real implementation.
class MacUpdaterSelection extends MacUpdater {
	static filter(files: ResolvedUpdateFileInfo[], isArm64Mac: boolean) {
		return MacUpdater.filterFilesForArch(files, isArm64Mac);
	}
}

const realArch = process.arch;
function setProcessArch(arch: string) {
	Object.defineProperty(process, "arch", { value: arch, configurable: true });
}

/** Runs electron-updater's own Mac file selection (MacUpdater.doDownloadUpdate) on our asset names. */
function pickUpdateFile(machine: { isArm64Mac: boolean; processArch: string }) {
	setProcessArch(machine.processArch);
	const files = MacUpdaterSelection.filter(latestMacFiles, machine.isArm64Mac);
	return findFile(files, "zip", ["pkg", "dmg"])?.info.url;
}

// An Intel Mac user downloaded the arm64-only .pkg and could not run it. The download site
// (itsdu-site) skips its chip chooser and hands out the file directly when macOS has a single
// installer whose name contains "universal".
describe("macOS download", () => {
	it("ships exactly one installer, a universal dmg", () => {
		expect(installers).toEqual([artifactName("universal", "dmg")]);
	});

	it("names it so the site detects it as universal, not as one chip", () => {
		const [name] = installers;
		expect(name).toContain("universal");
		expect(name).not.toMatch(/arm64|x64/);
	});
});

describe("macOS auto-update from latest-mac.yml", () => {
	afterEach(() => setProcessArch(realArch));

	it("keeps per-arch update zips (electron-updater updates from zip, never dmg)", () => {
		expect(updateZips).toEqual([
			artifactName("x64", "zip"),
			artifactName("arm64", "zip"),
		]);
	});

	it("keeps the update zip names the previous releases used, so differential downloads find the old blockmap", () => {
		expect(updateZips).toEqual([
			`ITSDU-Mac-${VERSION}-x64-Installer.zip`,
			`ITSDU-Mac-${VERSION}-arm64-Installer.zip`,
		]);
	});

	it("updates an Intel Mac from the x64 zip", () => {
		expect(pickUpdateFile({ isArm64Mac: false, processArch: "x64" })).toBe(
			artifactName("x64", "zip"),
		);
	});

	it("updates an Apple silicon Mac from the arm64 zip", () => {
		expect(pickUpdateFile({ isArm64Mac: true, processArch: "arm64" })).toBe(
			artifactName("arm64", "zip"),
		);
	});

	it("moves an x64 build running under Rosetta onto the arm64 zip", () => {
		expect(pickUpdateFile({ isArm64Mac: true, processArch: "x64" })).toBe(
			artifactName("arm64", "zip"),
		);
	});
});
