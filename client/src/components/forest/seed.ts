export function seed(value: number) {
  return () => {
    value = (Math.imul(value,1664525)+1013904223)>>>0;
    return value/4294967296;
  };
}
