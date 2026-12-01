export const cvTemplates = {
  routeLabel: 'CV templates',
  hero: {
    inventoryLabel: '3 built-in templates · PDF export in the builder',
    title: 'Start with a hiring-ready CV template',
    description:
      'Choose a template that is already wired to the builder, edit the content around your profile, and export a PDF when it is ready to send.',
    primaryAction: 'Start with a template',
    secondaryAction: 'Browse templates',
  },
  stats: {
    readyTemplates: '{{count}} ready template',
    categoryGroups: '{{count}} category groups',
    exportReady: 'PDF export in builder',
  },
  filters: {
    label: 'Filter CV templates by career group',
    countLabel: '{{count}} templates',
    searchPlaceholder: 'Search CV templates by name or style...',
    reset: 'Reset filters',
    emptyTitle: 'No matching template yet',
    emptyDescription: 'Try “All” or adjust your search keyword.',
  },
  categories: {
    all: 'All',
    it: 'Information technology',
    marketing: 'Marketing / PR',
    sales: 'Sales / Business',
    hr: 'Human resources / Admin',
  },
  card: {
    readyLabel: 'Ready to use',
    categoriesLabel: 'Best for',
    useTemplate: 'Use this template',
    previewAlt: 'Preview of the {{name}} CV template',
  },
  templateReplaceDialog: {
    title: 'Replace CV template?',
    description: 'The new template will replace all current content in this design.',
    templateLabel: 'Template to apply',
    cancel: 'Cancel',
    confirm: 'Apply template',
  },
  notes: {
    title: 'Current flow',
    items: [
      'Builder data stays in place while candidates switch configuration tabs.',
      'Professional, Minimal, and Modern each have a live renderer and are ready to use now.',
      'New templates should only enable the action after their renderer exists.',
    ],
  },
  upcoming: {
    title: 'In preparation',
    description: 'These layouts are shown as direction only. Their buttons stay disabled until a matching renderer ships.',
    badge: 'Coming soon',
    items: [
      {
        name: 'Minimal ATS',
        description: 'One column, restrained color, tuned for fast screening and ATS-friendly reading.',
        category: 'IT / Operations',
      },
      {
        name: 'Portfolio Focus',
        description: 'For candidates who need projects and outcomes to lead the story.',
        category: 'Marketing / Product',
      },
      {
        name: 'Graduate Start',
        description: 'A lighter structure for education, activities, and first work experience.',
        category: 'Entry level',
      },
    ],
  },
}
