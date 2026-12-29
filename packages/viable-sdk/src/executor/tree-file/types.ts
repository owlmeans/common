/** How one executor names the files of its tree and refuses one. */
export interface TreeFileHost {
  /** A caller's path as an absolute one inside the project's root; throws when the name itself climbs out. */
  resolve: (file: string) => string
  /** What is thrown for a path whose links lead out of the root. */
  escaped: (file: string) => Error
}

/** The files of one project tree, for whoever must stay inside it or change one of them. */
export interface TreeFileHelper {
  /**
   * Where a file really is, its links followed; refused outside the root. A file that does not exist
   * yet is placed by its nearest existing folder.
   */
  within: (file: string) => Promise<string>
  /**
   * Runs a change of one file once every earlier change of it in this process has ended, whatever
   * path each of them named it by.
   */
  exclusive: <T>(file: string, change: () => Promise<T>) => Promise<T>
  /**
   * Replaces a file whole: written beside it and renamed over it, so a reader never sees half of it.
   * An existing file keeps its mode; missing folders are created. `path` is absolute.
   */
  replace: (path: string, content: string | Uint8Array) => Promise<void>
}
