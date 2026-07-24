#!/usr/bin/env node
/**
 * Convenience launcher: node mcp/run.mjs
 * Prefer: npm run mcp  (tsx)
 */
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const server = path.join(here, 'server.ts')
const child = spawn('npx', ['tsx', server], {
  cwd: path.join(here, '..'),
  stdio: 'inherit',
  shell: true,
  env: process.env,
})
child.on('exit', (code) => process.exit(code ?? 0))
