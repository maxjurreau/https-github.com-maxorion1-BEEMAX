export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export interface Validator<T> {
  validate(value: T): ValidationResult;
}
