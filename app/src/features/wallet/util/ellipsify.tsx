/** Shortens an address to its head and tail: `8fQx…3kLp`. */
export function ellipsify(value: string, length = 4) {
  return value.length > length * 2 ? `${value.slice(0, length)}…${value.slice(-length)}` : value
}
