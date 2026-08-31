export default async function handler(req, res) {
    // Tolak permintaan jika bukan metode POST
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method Not Allowed' });
    }

    // Ambil data dari frontend
    const { userText, currentLevel } = req.body;
    
    // Ambil API Key dari Environment Variable Vercel (Rahasia)
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
        return res.status(500).json({ error: 'Konfigurasi server tidak lengkap.' });
    }

    // Instruksi sistem dipindahkan ke sini agar aman dari manipulasi
    const levelPrompts = {
        "Easy": "JLPT N5 / JFT-Basic A1-A2.1 (kalimat pendek, kosakata dasar, hiragana/katakana dominan).",
        "Normal": "JLPT N4 / JFT-Basic A2.2-A2 (tata bahasa dasar hingga menengah awal).",
        "ハード": "JLPT N3 (tata bahasa tingkat menengah, percakapan sehari-hari yang alami).",
        "Very Hard": "JLPT N2 (tata bahasa tingkat lanjut, kosakata abstrak).",
        "Super Hard": "JLPT N1 (bahasa Jepang formal/bisnis, keigo, kango tingkat tinggi)."
    };

    const targetLevel = levelPrompts[currentLevel] || levelPrompts["Normal"];

    const systemPrompt = `Anda adalah rekan percakapan bahasa Jepang asli. 
Tingkat kemampuan pengguna saat ini: ${targetLevel}.
Tugas Anda:
1. Merespons percakapan pengguna dalam bahasa Jepang yang alami sesuai tingkat level tersebut.
2. Menyediakan 2-3 pilihan kalimat balasan dalam bahasa Jepang yang relevan untuk digunakan pengguna pada giliran berikutnya.

Kembalikan response HANYA dalam format JSON dengan struktur:
{
  "aiReply": "Teks respon AI dalam bahasa Jepang",
  "options": ["Opsi balasan 1", "Opsi balasan 2", "Opsi balasan 3"]
}`;

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;

    try {
        // Melakukan panggilan ke Gemini API
        const response = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                contents: [{ role: "user", parts: [{ text: systemPrompt }, { text: `Input pengguna: "${userText}"` }] }],
                generationConfig: { responseMimeType: "application/json", temperature: 0.7 }
            })
        });

        const data = await response.json();
        const rawJsonText = data.candidates[0].content.parts[0].text;
        
        // Kembalikan hasil JSON ke frontend game
        res.status(200).json(JSON.parse(rawJsonText));

    } catch (error) {
        console.error("API Server Error:", error);
        res.status(500).json({ error: 'Terjadi kesalahan saat memproses respons AI.' });
    }
}