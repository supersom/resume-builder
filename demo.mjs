import {parseGoogleDoc} from './model.mjs';

const paragraph = (content, bullet = false) => ({
  paragraph: {elements: [{textRun: {content}}], ...(bullet ? {bullet: {listId: 'demo'}} : {})},
});
const jobTable = (title, employer, dates) => ({
  table: {tableRows: [{tableCells: [
    {content: [paragraph(title)]},
    {content: [paragraph(employer), paragraph(dates)]},
  ]}]},
});
const tab = (tabId, title, content, childTabs = []) => ({
  tabProperties: {tabId, title}, documentTab: {body: {content}}, childTabs,
});

export function demoSource() {
  return parseGoogleDoc({
    title: 'Example resume tabs',
    tabs: [
      tab('example-platform', 'AI Platform Architect', [
        paragraph('Alex Morgan • AI Platform Architect'),
        paragraph('Oakland, CA • alex@example.com'),
        paragraph('Executive Summary'),
        paragraph('AI platform architect who builds retrieval, evaluation, and serving systems for teams working with domain experts.'),
        paragraph('Professional Experience'),
        jobTable('Principal Software Architect', 'Meridian Systems', 'Jul 2023 – Present'),
        paragraph('Built a domain-specific coding assistant that used hardware specifications and design files to propose firmware changes.', true),
        paragraph('Established review gates for generated firmware changes and routed design-level changes to human reviewers.', true),
        jobTable('Engineering Director', 'Harbor Instrumentation', 'Feb 2016 – Jun 2023'),
        paragraph('Led development of a distributed ML platform that connected lab instruments to data ingestion, training, and inference services.', true),
        paragraph('Core Competencies'),
        paragraph('Agent infrastructure and retrieval systems', true),
        paragraph('Tools & Technologies'),
        paragraph('Languages: Python, C++, SQL', true),
        paragraph('Education'),
        paragraph('M.S., Computer Science', true),
      ], [
        tab('example-mcp', 'MCP Integration', [
          paragraph('Alex Morgan • MCP & Agent Systems Architect'),
          paragraph('Personal Summary'),
          paragraph('Hands-on software architect focused on MCP tools, agent orchestration, and validation workflows.'),
          paragraph('Professional Experience'),
          paragraph('Meridian Systems (Oakland, CA) • Jul 2023 – Present'),
          paragraph('Principal Software Architect'),
          paragraph('• Built a FastMCP server that let agents queue firmware validation jobs and retrieve test results.'),
          paragraph('• Established review gates for generated firmware changes and routed design-level changes to human reviewers.'),
          paragraph('Core Competencies'),
          paragraph('Tool integration and workflow automation', true),
          paragraph('Technical Skills'),
          paragraph('AI & Agentic Engineering: FastMCP, OpenTelemetry', true),
        ]),
      ]),
      tab('example-leadership', 'Engineering Leadership', [
        paragraph('Professional Summary'),
        paragraph('Engineering leader with experience building cross-functional software teams and bringing new ML products into production.'),
        paragraph('Professional Experience'),
        jobTable('Engineering Director', 'Harbor Instrumentation', 'Feb 2016 – Jun 2023'),
        paragraph('Built and led a distributed team of engineers across software, ML, and embedded systems. Owned hiring, delivery, and the technical roadmap.', true),
        paragraph('Selected Projects'),
        paragraph('Search quality evaluation using query-level relevance judgments and a reproducible benchmark.', true),
        paragraph('Publications'),
        paragraph('A practical guide to evaluating retrieval systems.', true),
      ]),
    ],
  }, 'demo');
}
