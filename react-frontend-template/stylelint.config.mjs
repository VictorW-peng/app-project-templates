export default {
  extends: ['stylelint-config-standard'],
  ignoreFiles: ['dist/**', 'coverage/**', 'playwright-report/**', 'test-results/**'],
  rules: {
    'custom-property-pattern': [
      '^app-[a-z0-9]+(?:-[a-z0-9]+)*$',
      { message: 'Use the brand-independent --app-* token namespace.' },
    ],
    'custom-property-empty-line-before': null,
    'declaration-no-important': true,
    'selector-class-pattern': [
      '^[a-z][a-z0-9]*(?:-[a-z0-9]+)*(?:__[a-z][a-z0-9]*(?:-[a-z0-9]+)*)?(?:--[a-z][a-z0-9]*(?:-[a-z0-9]+)*)?$',
      { message: 'Use a module-scoped kebab-case or BEM class name.' },
    ],
  },
};
