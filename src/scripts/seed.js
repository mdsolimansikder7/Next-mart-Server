import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { CategoryModel } from '../modules/categories/category.model.js';
import { UserModel } from '../modules/users/user.model.js';
const DEFAULT_CATEGORIES = [
    { name: 'UI Kits & Design Systems', slug: 'ui-kits', description: 'Figma, Sketch, and Adobe XD design systems', icon: 'palette' },
    { name: 'Web Templates', slug: 'web-templates', description: 'Next.js, React, Tailwind, and SaaS starter kits', icon: 'code' },
    { name: 'Notion Templates', slug: 'notion-templates', description: 'Productivity, CRM, and finance Notion workspaces', icon: 'layout' },
    { name: 'eBooks & Guides', slug: 'ebooks', description: 'Technical guides, playbooks, and digital books', icon: 'book' },
    { name: 'Icons & Illustrations', slug: 'icons-illustrations', description: 'Vector icon packs and 3D illustrations', icon: 'sparkles' },
    { name: 'Audio & Motion', slug: 'audio-motion', description: 'SFX packs, LUTs, and motion templates', icon: 'film' },
];
async function seed() {
    await connectDatabase();
    for (const cat of DEFAULT_CATEGORIES) {
        await CategoryModel.findOneAndUpdate({ slug: cat.slug }, { $setOnInsert: cat }, { upsert: true, new: true });
    }
    const adminEmail = process.env.SEED_ADMIN_EMAIL || 'admin@nextmart.dev';
    await UserModel.findOneAndUpdate({ email: adminEmail }, {
        $setOnInsert: {
            email: adminEmail,
            name: 'Nextmart Admin',
            role: 'admin',
            status: 'active',
            provider: 'credentials',
            verification: {
                emailVerified: true,
                verifiedAt: new Date(),
                isVerifiedCreator: false,
            },
        },
    }, { upsert: true, new: true });
    console.log('[Seed] Default categories and initial admin account ensured.');
    await disconnectDatabase();
}
seed().catch((err) => {
    console.error('[Seed] Failed:', err);
    process.exit(1);
});
