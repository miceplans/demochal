// jsdom은 <dialog>의 showModal/close를 구현하지 않아, 공통 Modal을 쓰는 화면을 테스트할 수 있게 open 속성만 흉내 낸다.
if (typeof HTMLDialogElement !== 'undefined') {
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) {
    this.open = false;
  };
}
