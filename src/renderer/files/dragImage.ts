// The drag image of an insert into the harness (031 D15, 127): a label with what is dragged.
export function setDragLabel(data: DataTransfer, text: string): void {
  const ghost = document.createElement('div');
  ghost.className = 'files-drag-image';
  ghost.textContent = text;
  document.body.appendChild(ghost);
  data.setDragImage(ghost, 8, 8);
  requestAnimationFrame(() => ghost.remove());
}
