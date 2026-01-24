/** @type {import('xo').FlatXoConfig} */

const xoConfig = {
    prettier: true,
    semicolon: false,
    space: true,
    rules: {
        'capitalized-comments': 0,
        'function-paren-newline': 0,
        'implicit-arrow-linebreak': 0,
        'unicorn/prevent-abbreviations': 0,
        'arrow-body-style': ['error', 'as-needed'],

        '@typescript-eslint/no-unsafe-call': 0,
        '@typescript-eslint/no-unsafe-assignment': 0,
    },
}

export default xoConfig
