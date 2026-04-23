/**
 * MRM GAMES STORE - Core Logic (Supabase Version)
 */

// --- Supabase Configuration ---
const SUPABASE_URL = 'sb_publishable_ZTCBg2BOTyelqQwcHOQA5g_rccVkIyX';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5uemRtamNldHJ3b2Zmc2RpYm1zIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY5NDc3NDgsImV4cCI6MjA5MjUyMzc0OH0.BUS2UaEwpxYMUz3FlEBjzvZ9k_rg4DQG_4SSRrU66u0';

let db = null;

function initSupabase() {
    try {
        if (typeof supabase !== 'undefined') {
            // The CDN provides a global 'supabase' object
            db = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
            console.log('Supabase initialized successfully.');
        } else {
            console.error('Supabase library not found. Check your CDN link in index.html.');
        }
    } catch (err) {
        console.error('Failed to initialize Supabase:', err);
    }
}

// Run initialization
initSupabase();

document.addEventListener('DOMContentLoaded', () => {
    // Initialize Snow Effect
    initSnow();

    // Data Management
    const store = {
        getGames: async () => {
            if (!db) {
                console.warn('Database not connected. Please check your Supabase keys.');
                return [];
            }
            const { data, error } = await db
                .from('games')
                .select('*')
                .order('created_at', { ascending: false });
            
            if (error) {
                console.error('Error fetching games:', error.message);
                return [];
            }
            return data.map(g => ({
                id: g.id,
                title: g.title,
                link: g.download_link,
                images: g.image_urls || []
            }));
        },
        addGame: async (gameData, files) => {
            if (!db) throw new Error('Database not connected.');

            const imageUrls = [];
            // Upload images to Supabase Storage
            for (const file of files) {
                const fileExt = file.name.split('.').pop();
                const fileName = `${Math.random().toString(36).substring(2)}.${fileExt}`;
                const filePath = `${Date.now()}-${fileName}`;

                const { data, error } = await db.storage
                    .from('game-images')
                    .upload(filePath, file);

                if (error) {
                    console.error('Upload error:', error.message);
                    continue;
                }

                const { data: { publicUrl } } = db.storage
                    .from('game-images')
                    .getPublicUrl(filePath);
                
                imageUrls.push(publicUrl);
            }

            // Save metadata to DB
            const { error } = await db
                .from('games')
                .insert([{
                    title: gameData.title,
                    download_link: gameData.link,
                    image_urls: imageUrls
                }]);

            if (error) throw error;
        },
        deleteGame: async (id) => {
            if (!db) return;
            const { error } = await db
                .from('games')
                .delete()
                .eq('id', id);
            
            if (error) {
                console.error('Delete error:', error.message);
                alert('Error deleting game: ' + error.message);
            }
            await renderGames();
        }
    };

    // Components
    const loginModal = document.getElementById('login-modal');
    const openLoginBtn = document.getElementById('open-login');
    const closeLoginBtn = document.getElementById('close-login');
    const loginForm = document.getElementById('login-form');
    const uploadForm = document.getElementById('upload-form');
    const imageUpload = document.getElementById('image-upload');
    const gameGrid = document.getElementById('game-display');
    const adminGrid = document.getElementById('admin-game-display');
    const searchInput = document.getElementById('game-search');
    const suggestionsBox = document.getElementById('search-suggestions');

    // --- Authentication ---
    if (openLoginBtn) {
        openLoginBtn.addEventListener('click', () => {
            loginModal.style.display = 'flex';
        });
    }

    if (closeLoginBtn) {
        closeLoginBtn.addEventListener('click', () => {
            loginModal.style.display = 'none';
        });
    }

    if (loginForm) {
        loginForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const user = document.getElementById('username').value;
            const pass = document.getElementById('password').value;

            if (user === 'MRM' && pass === '13947052') {
                localStorage.setItem('mrm_admin_auth', 'true');
                window.location.href = 'admin.html';
            } else {
                alert('Invalid Credentials!');
            }
        });
    }

    // --- Search Logic ---
    const placeholderGames = ["Cyberpunk 2077", "GTA V", "Elden Ring", "Minecraft", "Spider-Man"];
    let placeholderIdx = 0;

    if (searchInput) {
        setInterval(() => {
            searchInput.placeholder = `Search for ${placeholderGames[placeholderIdx]}...`;
            placeholderIdx = (placeholderIdx + 1) % placeholderGames.length;
        }, 3000);

        searchInput.addEventListener('input', async (e) => {
            const query = e.target.value.toLowerCase();
            const games = await store.getGames();
            
            if (query.length === 0) {
                suggestionsBox.style.display = 'none';
                renderGames();
                return;
            }

            const matched = games.filter(g => g.title.toLowerCase().includes(query));
            
            if (matched.length > 0) {
                suggestionsBox.innerHTML = matched.slice(0, 5).map(g => `
                    <div class="suggestion-item" data-id="${g.id}">${g.title}</div>
                `).join('');
                suggestionsBox.style.display = 'block';
            } else {
                suggestionsBox.style.display = 'none';
            }

            renderGames(matched);
        });

        suggestionsBox.addEventListener('click', async (e) => {
            if (e.target.classList.contains('suggestion-item')) {
                searchInput.value = e.target.textContent;
                suggestionsBox.style.display = 'none';
                const id = e.target.dataset.id;
                const games = await store.getGames();
                const selected = games.filter(g => g.id === id);
                renderGames(selected);
            }
        });
    }

    // --- Image Upload Handling ---
    let pendingFiles = [];
    if (imageUpload) {
        imageUpload.addEventListener('change', (e) => {
            const files = Array.from(e.target.files);
            const status = document.getElementById('file-status');
            const preview = document.getElementById('image-previews');
            
            status.textContent = `Selected ${files.length} images...`;
            preview.innerHTML = '';
            pendingFiles = files;

            for (const file of files) {
                const reader = new FileReader();
                reader.onload = (e) => {
                    const img = document.createElement('img');
                    img.src = e.target.result;
                    img.style.width = '60px';
                    img.style.height = '60px';
                    img.style.objectFit = 'cover';
                    img.style.borderRadius = '5px';
                    preview.appendChild(img);
                };
                reader.readAsDataURL(file);
            }
        });
    }

    if (uploadForm) {
        uploadForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const submitBtn = uploadForm.querySelector('button[type="submit"]');
            const title = document.getElementById('game-title').value;
            const link = document.getElementById('download-link').value;

            if (pendingFiles.length === 0) {
                alert('Please select at least one image.');
                return;
            }

            if (!db || SUPABASE_URL.includes('your-project-id')) {
                alert('Please configure your Supabase keys in script.js first!');
                return;
            }

            try {
                submitBtn.disabled = true;
                submitBtn.textContent = 'Uploading to Supabase...';
                
                await store.addGame({ title, link }, pendingFiles);
                
                alert('Game added successfully!');
                uploadForm.reset();
                document.getElementById('image-previews').innerHTML = '';
                document.getElementById('file-status').textContent = 'Click to upload images';
                pendingFiles = [];
                await renderGames();
            } catch (err) {
                console.error('Store error:', err);
                alert('Error adding game: ' + (err.message || err));
            } finally {
                submitBtn.disabled = false;
                submitBtn.textContent = 'Add Game to Store';
            }
        });
    }

    // --- Rendering Logic ---
    async function renderGames(filtered = null) {
        const target = gameGrid || adminGrid;
        if (!target) return;

        // Show loading if not filtered
        if (!filtered) {
            target.innerHTML = `<div class="loading-status" style="grid-column: 1/-1; text-align: center; color: var(--primary-red); padding: 40px;">Syncing with Supabase...</div>`;
        }

        const games = filtered || await store.getGames();
        
        if (games.length === 0) {
            const msg = (!db || SUPABASE_URL.includes('your-project-id')) 
                ? 'Waiting for Supabase Configuration...' 
                : 'No games found in database.';
            target.innerHTML = `<div style="grid-column: 1/-1; text-align: center; color: #666; padding: 40px;">${msg}</div>`;
            return;
        }

        target.innerHTML = games.map(game => `
            <div class="game-card" data-id="${game.id}">
                <div class="slider-container">
                    ${game.images && game.images.length > 0 ? game.images.map((img, i) => `
                        <img src="${img}" class="slider-img ${i === 0 ? 'active' : ''}" alt="${game.title}" onerror="this.src='https://via.placeholder.com/400x200?text=Image+Not+Found'">
                    `).join('') : `<img src="https://via.placeholder.com/400x200?text=No+Images" class="slider-img active">`}
                </div>
                <div class="card-content">
                    <h3 class="game-title">${game.title}</h3>
                    <a href="${game.link}" target="_blank" class="btn download-btn">Download Now</a>
                    ${adminGrid ? `<button class="btn delete-btn" onclick="confirmDelete('${game.id}')">Delete Game</button>` : ''}
                </div>
            </div>
        `).join('');

        initSliders();
    }


    function initSliders() {
        const cards = document.querySelectorAll('.game-card');
        cards.forEach(card => {
            const images = card.querySelectorAll('.slider-img');
            if (images.length <= 1) return;

            let current = 0;
            const interval = setInterval(() => {
                if (!document.contains(card)) {
                    clearInterval(interval);
                    return;
                }
                images[current].classList.remove('active');
                current = (current + 1) % images.length;
                images[current].classList.add('active');
            }, 3000 + Math.random() * 2000);
        });
    }

    // --- Global Helpers ---
    window.confirmDelete = async (id) => {
        if (confirm('Are you sure you want to delete this game?')) {
            await store.deleteGame(id);
        }
    };

    // --- Snow Effect ---
    function initSnow() {
        const canvas = document.getElementById('snow-canvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        
        let width, height, particles;

        function resize() {
            width = canvas.width = window.innerWidth;
            height = canvas.height = window.innerHeight;
            particles = Array.from({ length: 100 }, () => ({
                x: Math.random() * width,
                y: Math.random() * height,
                r: Math.random() * 3 + 1,
                d: Math.random() * 1,
                s: Math.random() * 1 + 0.5
            }));
        }

        function draw() {
            ctx.clearRect(0, 0, width, height);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
            ctx.beginPath();
            particles.forEach(p => {
                ctx.moveTo(p.x, p.y);
                ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2, true);
            });
            ctx.fill();
            update();
        }

        function update() {
            particles.forEach(p => {
                p.y += p.s;
                p.x += Math.sin(p.d) * 0.5;
                if (p.y > height) {
                    p.y = -10;
                    p.x = Math.random() * width;
                }
            });
            requestAnimationFrame(draw);
        }

        window.addEventListener('resize', resize);
        resize();
        draw();
    }

    // Initial Render
    renderGames();
});

