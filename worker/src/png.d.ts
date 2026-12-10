/** wrangler.toml's Data rule turns a .png import into the file's bytes. */
declare module '*.png' {
  const bytes: ArrayBuffer;
  export default bytes;
}
