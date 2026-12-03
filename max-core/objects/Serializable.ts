export interface Serializable<T> {
  serialize(): string;
  toJSON(): T;
}
