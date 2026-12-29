// Reconcile by physical ID. The visible hand can change objects on every
// snapshot, even if nobody drew, paid or placed anything.
export function reconcileOrder(order: number[], ids: number[]): number[] {
  const next = order.filter(id => ids.includes(id));
  for (const id of ids) if (!next.includes(id)) next.push(id);
  return next.length === order.length && next.every((id, i) => id === order[i]) ? order : next;
}

export function moveInHand(order: number[], id: number, target: number): number[] {
  const from = order.indexOf(id);
  const to = order.indexOf(target);
  if (from < 0 || to < 0 || from === to) return order;
  const next = order.slice();
  next.splice(from, 1);
  next.splice(to, 0, id);
  return next;
}
