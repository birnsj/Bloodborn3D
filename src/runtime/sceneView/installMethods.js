/**
 * Copy the methods of helper classes onto a target class prototype.
 * Lets one large class live in several files without changing behaviour or `this`.
 * Overwrites on re-install so Vite HMR of a method module can refresh the live class.
 */
export function installMethods(Target, sources) {
  for (const Source of sources) {
    for (const key of Reflect.ownKeys(Source.prototype)) {
      if (key === 'constructor') continue;
      Object.defineProperty(
        Target.prototype,
        key,
        Object.getOwnPropertyDescriptor(Source.prototype, key),
      );
    }
  }
}
