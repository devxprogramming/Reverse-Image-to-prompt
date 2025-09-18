import { GoogleGenAI, Type } from "@google/genai";

const App = () => {
    // DOM Elements
    const imageUploadArea = document.getElementById('image-upload-area') as HTMLDivElement;
    const fileInput = document.getElementById('file-input') as HTMLInputElement;
    const urlInput = document.getElementById('url-input') as HTMLInputElement;
    const loadUrlBtn = document.getElementById('load-url-btn') as HTMLButtonElement;
    const uploadPromptText = document.getElementById('upload-prompt-text') as HTMLDivElement;
    const imagePreviewContainer = document.getElementById('image-preview-container') as HTMLDivElement;
    const imagePreview = document.getElementById('image-preview') as HTMLImageElement;
    const removeImageBtn = document.getElementById('remove-image-btn') as HTMLButtonElement;
    const generateBtn = document.getElementById('generate-btn') as HTMLButtonElement;
    const loader = document.getElementById('loader') as HTMLDivElement;
    const errorMessage = document.getElementById('error-message') as HTMLDivElement;
    const outputBox = document.getElementById('output-box') as HTMLDivElement;
    const promptOutput = document.getElementById('prompt-output') as HTMLPreElement;
    const copyBtn = document.getElementById('copy-btn') as HTMLButtonElement;
    const formatJsonRadio = document.getElementById('format-json') as HTMLInputElement;

    // State
    let isLoading = false;
    let imageData: { base64: string; mimeType: string } | null = null;

    // Initialize Gemini AI
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });

    const setLoading = (loading: boolean) => {
        isLoading = loading;
        generateBtn.disabled = loading;
        if (loading) {
            loader.classList.remove('hidden');
            outputBox.classList.add('hidden');
            errorMessage.classList.add('hidden');
            (generateBtn.querySelector('.btn-text') as HTMLSpanElement).textContent = 'Generating...';
        } else {
            loader.classList.add('hidden');
            (generateBtn.querySelector('.btn-text') as HTMLSpanElement).textContent = 'Generate Prompt';
        }
    };
    
    const showError = (message: string) => {
        errorMessage.textContent = `Error: ${message}`;
        errorMessage.classList.remove('hidden');
        outputBox.classList.add('hidden');
    };

    const dataUrlToBase64 = (dataUrl: string) => dataUrl.split(',')[1];

    const blobToBase64 = (blob: Blob): Promise<string> => {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.readAsDataURL(blob);
            reader.onloadend = () => {
                if (reader.result) {
                    resolve(dataUrlToBase64(reader.result as string));
                } else {
                    reject(new Error("Failed to read blob."));
                }
            };
            reader.onerror = (error) => reject(error);
        });
    };

    const displayImagePreview = (base64: string, mimeType: string) => {
        imagePreview.src = `data:${mimeType};base64,${base64}`;
        uploadPromptText.classList.add('hidden');
        imagePreviewContainer.classList.remove('hidden');
        errorMessage.classList.add('hidden');
    };

    const handleFileSelect = async (file: File | null) => {
        if (!file) return;

        const validTypes = ['image/png', 'image/jpeg', 'image/webp'];
        if (!validTypes.includes(file.type)) {
            showError('Invalid file type. Please upload a PNG, JPG, or WEBP image.');
            return;
        }

        try {
            const base64 = await blobToBase64(file);
            imageData = { base64, mimeType: file.type };
            urlInput.value = ''; // Clear URL input
            displayImagePreview(base64, file.type);
        } catch (error) {
            console.error('File reading error:', error);
            showError('Could not read the selected file.');
            imageData = null;
        }
    };

    const handleUrlLoad = async () => {
        const url = urlInput.value.trim();
        if (!url) {
            showError("Please enter a valid URL.");
            return;
        }

        // Simple URL validation
        try {
            new URL(url);
        } catch (_) {
            showError("Invalid URL format.");
            return;
        }

        try {
            const response = await fetch(url);
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            
            const blob = await response.blob();
            const validTypes = ['image/png', 'image/jpeg', 'image/webp'];
            if (!validTypes.includes(blob.type)) {
                 showError('The URL does not point to a valid PNG, JPG, or WEBP image.');
                 return;
            }

            const base64 = await blobToBase64(blob);
            imageData = { base64, mimeType: blob.type };
            fileInput.value = ''; // Clear file input
            displayImagePreview(base64, blob.type);

        } catch (error) {
            console.error("URL fetch error:", error);
            showError("Failed to fetch image from URL. This is likely due to browser security (CORS policy). Please download the image and upload it directly.");
            imageData = null;
        }
    };

    const handleRemoveImage = () => {
        imageData = null;
        fileInput.value = ''; // Reset file input
        urlInput.value = ''; // Reset URL input
        imagePreview.src = '#';
        uploadPromptText.classList.remove('hidden');
        imagePreviewContainer.classList.add('hidden');
        outputBox.classList.add('hidden');
    };

    const handleGenerate = async () => {
        if (isLoading) return;
        if (!imageData) {
            showError("Please upload or load an image first.");
            return;
        }

        setLoading(true);
        
        const textPartJson = {
            text: "Analyze this image in extreme detail. Based on your analysis, provide a JSON object that breaks down the elements required to generate a similar image using a text-to-image AI like Midjourney. The JSON must conform to the provided schema."
        };

        const textPartMidjourney = {
            text: "Analyze this image and generate a detailed, creative, and evocative Midjourney prompt that could be used to create a similar image. The prompt should be a single, cohesive paragraph. Describe the main subject, the scene, environment, lighting, colors, and overall composition. Conclude the prompt with relevant Midjourney parameters like `--ar 16:9 --v 6.0 --style raw`."
        };

        const imagePart = {
            inlineData: {
                data: imageData.base64,
                mimeType: imageData.mimeType,
            },
        };
        
        const useJsonFormat = formatJsonRadio.checked;

        try {
            let response;
            if (useJsonFormat) {
                const schema = {
                  type: Type.OBJECT,
                  properties: {
                    subject: { type: Type.STRING, description: 'A detailed description of the main subject(s) of the image.' },
                    style: { type: Type.STRING, description: 'The artistic style of the image (e.g., photorealistic, impressionistic, cyberpunk, watercolor).' },
                    lighting: { type: Type.STRING, description: 'Description of the lighting, time of day, light sources, and mood.' },
                    composition: { type: Type.STRING, description: 'Description of the composition and camera angle (e.g., wide shot, close-up).' },
                    colors: { type: Type.STRING, description: 'Description of the dominant color palette and mood it creates.'},
                    fullPrompt: { type: Type.STRING, description: 'A complete Midjourney prompt combining all elements, including relevant parameters like --ar and --v.'}
                  },
                  required: ['subject', 'style', 'lighting', 'composition', 'colors', 'fullPrompt']
                };
                response = await ai.models.generateContent({
                    model: 'gemini-2.5-flash',
                    contents: [{ parts: [textPartJson, imagePart] }],
                    config: {
                        responseMimeType: "application/json",
                        responseSchema: schema,
                    }
                });
                const parsedJson = JSON.parse(response.text);
                promptOutput.textContent = JSON.stringify(parsedJson, null, 2);

            } else {
                response = await ai.models.generateContent({
                    model: 'gemini-2.5-flash',
                    contents: [{ parts: [textPartMidjourney, imagePart] }],
                });
                promptOutput.textContent = response.text.trim();
            }

            outputBox.classList.remove('hidden');
            errorMessage.classList.add('hidden');
        } catch (error) {
            console.error("Gemini API call failed:", error);
            showError("Failed to generate prompt. The image might be too complex or an API error occurred.");
        } finally {
            setLoading(false);
        }
    };

    const handleCopy = async () => {
        if (!promptOutput.textContent) return;
        try {
            await navigator.clipboard.writeText(promptOutput.textContent);
            copyBtn.setAttribute('aria-label', 'Copied!');
            copyBtn.innerHTML = `
                <svg xmlns="http://www.w3.org/2000/svg" height="24px" viewBox="0 -960 960 960" width="24px" fill="currentColor">
                    <path d="M382-240 154-468l43-43 185 185 382-382 43 43-425 425Z"/>
                </svg>
            `;
            setTimeout(() => {
                copyBtn.setAttribute('aria-label', 'Copy prompt to clipboard');
                 copyBtn.innerHTML = `
                    <svg xmlns="http://www.w3.org/2000/svg" height="24px" viewBox="0 -960 960 960" width="24px" fill="currentColor"><path d="M360-240q-22 0-38-16t-16-38v-526h60v526q0 4.75 2.625 7.375T380-280h350q4.75 0 7.375-2.625T440-290v-520h60v520q0 22-16 38t-38 38H360Zm160-120q-22 0-38-16t-16-38v-506q0-22 16-38t38-16h320q22 0 38 16t16 38v506q0 22-16 38t-38 16H520Zm0-60h320v-506H520v506Z"/></svg>
                 `;
            }, 2000);
        } catch (err) {
            console.error('Failed to copy text: ', err);
            showError('Could not copy prompt to clipboard.');
        }
    };
    
    // Event Listeners
    imageUploadArea.addEventListener('click', () => fileInput.click());
    removeImageBtn.addEventListener('click', handleRemoveImage);
    fileInput.addEventListener('change', (e) => handleFileSelect((e.target as HTMLInputElement).files?.[0] || null));
    loadUrlBtn.addEventListener('click', handleUrlLoad);
    
    // Drag and Drop
    imageUploadArea.addEventListener('dragover', (e) => {
        e.preventDefault();
        imageUploadArea.classList.add('dragover');
    });
    imageUploadArea.addEventListener('dragleave', (e) => {
        e.preventDefault();
        imageUploadArea.classList.remove('dragover');
    });
    imageUploadArea.addEventListener('drop', (e) => {
        e.preventDefault();
        imageUploadArea.classList.remove('dragover');
        if (e.dataTransfer?.files?.length) {
            handleFileSelect(e.dataTransfer.files[0]);
        }
    });

    generateBtn.addEventListener('click', handleGenerate);
    copyBtn.addEventListener('click', handleCopy);
};

// Run the app
App();