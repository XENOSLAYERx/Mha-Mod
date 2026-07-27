/** Test double for `@minecraft/server-ui`. Records calls, shows nothing. */

class BaseForm {
  constructor() {
    this.calls = [];
  }
  title(value) {
    this.calls.push(["title", value]);
    return this;
  }
  body(value) {
    this.calls.push(["body", value]);
    return this;
  }
  button(value) {
    this.calls.push(["button", value]);
    return this;
  }
  show() {
    return Promise.resolve({ canceled: true, cancelationReason: "UserClosed" });
  }
}

export class ActionFormData extends BaseForm {}
export class ModalFormData extends BaseForm {
  dropdown(...args) {
    this.calls.push(["dropdown", ...args]);
    return this;
  }
  slider(...args) {
    this.calls.push(["slider", ...args]);
    return this;
  }
}
export class MessageFormData extends BaseForm {
  button1(value) {
    return this.button(value);
  }
  button2(value) {
    return this.button(value);
  }
}
