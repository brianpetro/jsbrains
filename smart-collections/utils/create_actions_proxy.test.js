import test from 'node:test';
import assert from 'node:assert/strict';
import { create_actions_proxy } from "./create_actions_proxy.js";

test("create_actions_proxy resolves and materializes only the requested action", () => {
  let unused_reads = 0;
  const base_actions = {
    selected: {
      action() {
        return "base";
      },
    },
  };
  Object.defineProperty(base_actions, "unused", {
    enumerable: true,
    get() {
      unused_reads += 1;
      return {
        action() {
          return "unused";
        },
      };
    },
  });

  const ctx = { key: "item" };
  const actions = create_actions_proxy(ctx, [
    base_actions,
    {
      selected: {
        action() {
          return this.key;
        },
      },
    },
  ]);

  assert.equal(unused_reads, 0);
  assert.equal(actions.selected(), "item");
  assert.equal(unused_reads, 0);
});

test("create_actions_proxy preserves scoped and ordered source precedence", () => {
  class ScopedItem {}
  ScopedItem.key = "smart_source";

  const item = new ScopedItem();
  const actions = create_actions_proxy(item, [
    {
      action_key() {
        return "global";
      },
      smart_source: {
        action_key() {
          return "base scoped";
        },
      },
    },
    {
      action_key() {
        return "override global";
      },
      smart_source: {
        action_key() {
          return "override scoped";
        },
      },
    },
  ]);

  assert.equal(actions.action_key(), "override scoped");
});

test("create_actions_proxy caches scoped bucket classification across proxies", () => {
  class ScopedItem {}
  ScopedItem.key = "smart_source";

  let own_keys_calls = 0;
  const scoped_actions = new Proxy({
    first_action() {
      return "first";
    },
    second_action() {
      return "second";
    },
  }, {
    ownKeys(target) {
      own_keys_calls += 1;
      return Reflect.ownKeys(target);
    },
  });
  const action_source = {
    first_action() {
      return "global";
    },
    smart_source: scoped_actions,
  };
  const first_actions = create_actions_proxy(new ScopedItem(), [action_source]);
  const second_actions = create_actions_proxy(new ScopedItem(), [action_source]);

  assert.deepEqual(Object.keys(first_actions), ["first_action", "second_action"]);
  assert.equal(first_actions.first_action(), "first");
  assert.equal(own_keys_calls, 2);
  assert.equal(second_actions.second_action(), "second");
  assert.equal(own_keys_calls, 2);
});

test("create_actions_proxy caches bound actions and clones accessed action metadata", () => {
  const action_source = {
    action_key: {
      action() {
        return this;
      },
      settings_config: {
        nested: {
          value: 1,
        },
      },
    },
  };
  const first_item = { key: "first" };
  const second_item = { key: "second" };
  const first_actions = create_actions_proxy(first_item, [action_source]);
  const second_actions = create_actions_proxy(second_item, [action_source]);

  const first_action = first_actions.action_key;
  assert.equal(first_action, first_actions.action_key);
  assert.equal(first_action(), first_item);
  assert.equal(second_actions.action_key(), second_item);

  first_action.settings_config.nested.value = 2;
  assert.equal(second_actions.action_key.settings_config.nested.value, 1);
});

test("create_actions_proxy supports function, action object, and class registrations", () => {
  class ClassAction {
    constructor(ctx) {
      this.ctx = ctx;
    }

    run() {
      return this.ctx;
    }
  }

  const ctx = { key: "item" };
  const actions = create_actions_proxy(ctx, [{
    function_action() {
      return this;
    },
    object_action: {
      action() {
        return this;
      },
      display_name: "Object action",
    },
    class_action: ClassAction,
  }]);

  assert.equal(actions.function_action(), ctx);
  assert.equal(actions.object_action(), ctx);
  assert.equal(actions.object_action.display_name, "Object action");
  assert.equal(actions.class_action(), ctx);
  assert.equal(actions.class_action.instance instanceof ClassAction, true);
});

test("create_actions_proxy preserves reflection and local overrides", () => {
  class ScopedItem {}
  ScopedItem.key = "smart_source";

  const item = new ScopedItem();
  const actions = create_actions_proxy(item, [{
    global_action() {
      return "global";
    },
    smart_source: {
      scoped_action() {
        return "scoped";
      },
    },
    smart_block: {
      hidden_action() {
        return "hidden";
      },
    },
  }]);

  assert.deepEqual(Object.keys(actions), ["global_action", "scoped_action"]);
  assert.equal("global_action" in actions, true);
  assert.equal("scoped_action" in actions, true);
  assert.equal("hidden_action" in actions, false);

  actions.global_action = () => "local";
  assert.equal(actions.global_action(), "local");
  delete actions.global_action;
  assert.equal(actions.global_action(), "global");
  assert.equal(Object.prototype.toString.call(actions), "[object ActionsProxy]");
});

test("shared action registries resolve current source values for new proxies", () => {
  const action_source = {
    action_key() {
      return "first";
    },
  };
  const first_actions = create_actions_proxy({}, [action_source]);

  assert.equal(first_actions.action_key(), "first");

  action_source.action_key = function action_key() {
    return "second";
  };
  const second_actions = create_actions_proxy({}, [action_source]);

  assert.equal(first_actions.action_key(), "first");
  assert.equal(second_actions.action_key(), "second");
});
