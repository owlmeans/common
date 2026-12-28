/** A name that says it is the build of one operating system. */
export const PLATFORM_BUILD = /(?:^|[-_./])(?:linux|linuxmusl|darwin|macos|win32|windows|freebsd|openbsd|netbsd|sunos|android|aix|openharmony)(?:$|[-_.])/i

/** A name that says it is a Linux build. */
export const LINUX_BUILD = /(?:^|[-_./])linux(?:$|[-_.]|musl)/i

/** A Linux build for musl. */
export const MUSL_BUILD = /musl/i

/** A Linux build that names glibc. */
export const GLIBC_BUILD = /[-_.](?:gnu|glibc|gnueabi|gnueabihf)(?:$|[-_.])/i

/** The architecture servers run on — its build is the one named to a person. */
export const SERVER_BUILD = /x64|x86_64|amd64/i
