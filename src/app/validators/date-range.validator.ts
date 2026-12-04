import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

export const dueDateAfterIssueDateValidator: ValidatorFn = (
  group: AbstractControl
): ValidationErrors | null => {
  const issueDate = group.get('issueDate')?.value;
  const dueDate = group.get('dueDate')?.value;

  if (!issueDate || !dueDate) {
    return null;
  }

  return new Date(dueDate) < new Date(issueDate)
    ? { dueDateBeforeIssue: true }
    : null;
};