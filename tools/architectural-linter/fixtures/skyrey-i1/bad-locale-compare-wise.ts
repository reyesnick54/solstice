export function badSort(rows: { readonly id: string }[]): void {
  rows.sort((left, right) => left.id.localeCompare(right.id));
}