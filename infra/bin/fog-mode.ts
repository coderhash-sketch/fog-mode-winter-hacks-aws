#!/usr/bin/env node
import { App, Tags } from 'aws-cdk-lib';
import { FogModeStack } from '../lib/fog-mode-stack';

const app = new App();

const stackName = (app.node.tryGetContext('stackName') as string | undefined) ?? 'FogModeWinterHacksStack';
const deployEnv = (app.node.tryGetContext('deployEnv') as string | undefined) === 'prod' ? 'prod' : 'dev';
const region =
  (app.node.tryGetContext('region') as string | undefined) ??
  process.env.AWS_REGION ??
  process.env.CDK_DEFAULT_REGION ??
  'ap-south-1';
const opsAlertEmail = app.node.tryGetContext('opsAlertEmail') as string | undefined;
const corsContext = app.node.tryGetContext('corsAllowedOrigins') as string | string[] | undefined;
const corsAllowedOrigins = Array.isArray(corsContext)
  ? corsContext
  : typeof corsContext === 'string'
    ? corsContext.split(',').map((s) => s.trim()).filter(Boolean)
    : undefined;

const stack = new FogModeStack(app, stackName, {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region,
  },
  deployEnv,
  opsAlertEmail,
  corsAllowedOrigins,
  description: `Fog Mode — Predictive Journey Intelligence for Railways (${deployEnv}, ${region})`,
});

// Required governance tags (Section 13)
Tags.of(stack).add('Project', 'FogMode');
Tags.of(stack).add('Environment', deployEnv === 'prod' ? 'Production' : 'Hackathon');
Tags.of(stack).add('Owner', 'FogModeTeam');
Tags.of(stack).add('ManagedBy', 'AWS-CDK');
