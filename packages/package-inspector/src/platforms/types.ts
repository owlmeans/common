/**
 * Reads which of a package's dependencies are builds of ONE native binary. An ecosystem ships such a binary
 * as one optional package per platform (`x-linux-x64-gnu`, `x-linux-x64-musl`, `x-darwin-arm64`), and an
 * installer keeps only the build of the machine it runs on. Pure.
 */
export interface PackagePlatformHelper {
  /**
   * The Linux build among `names` — the optional dependencies of one package — that runs on one C library
   * only; `null` when there is none (no native build, or one Linux build for every C library). A tree
   * installed on a glibc image and run on a musl one does not start with it, and the other way round.
   */
  boundBuild: (names: readonly string[]) => string | null
  /** Whether `name` says it is the build of one operating system. */
  isBuild: (name: string) => boolean
  /** A bound build said to a person; `holder` is the package that ships it when it is not the one judged. */
  phraseOf: (build: string, holder?: string) => string
}
