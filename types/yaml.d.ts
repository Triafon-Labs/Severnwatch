// The location's settings file (locations/<LOCATION>.yaml, aliased in
// next.config.ts) is read by yaml-loader and checked by lib/locationConfig.ts,
// so it arrives untyped.
declare module "*.yaml" {
  const value: unknown;
  export default value;
}

declare module "@location-config" {
  const value: unknown;
  export default value;
}
