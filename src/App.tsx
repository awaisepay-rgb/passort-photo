import React, { useState, useRef } from 'react';
import { 
  Upload, 
  Download, 
  RefreshCw, 
  Camera, 
  User, 
  Palette, 
  Maximize, 
  Phone, 
  Briefcase,
  CheckCircle2,
  AlertCircle,
  Image as ImageIcon,
  Printer,
  FileText
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { GoogleGenAI } from "@google/genai";
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { jsPDF } from 'jspdf';

// Utility for tailwind classes
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Constants
const PASSPORT_SIZES = [
  { id: '2x2', label: '2 x 2 inches (USA)', value: '2x2 inches', mm: { w: 50.8, h: 50.8 } },
  { id: '1x1', label: '1 x 1 inch (Small)', value: '1x1 inch', mm: { w: 25.4, h: 25.4 } },
  { id: '35x45', label: '3.5 x 4.5 cm (UK/EU)', value: '3.5 x 4.5 cm', mm: { w: 35, h: 45 } },
  { id: '51x51', label: '51 x 51 mm (India)', value: '51 x 51 mm', mm: { w: 51, h: 51 } },
  { id: '33x48', label: '33 x 48 mm (China)', value: '33 x 48 mm', mm: { w: 33, h: 48 } },
];

const PRINT_PAGE_SIZES = [
  { id: 'a4', label: 'A4 Paper', mm: { w: 210, h: 297 } },
  { id: 'a5', label: 'A5 Paper', mm: { w: 148, h: 210 } },
  { id: '4x6', label: '4x6 Photo Paper', mm: { w: 101.6, h: 152.4 } },
];

const BG_COLORS = [
  { id: 'white', label: 'White', hex: '#FFFFFF', prompt: 'white' },
  { id: 'blue', label: 'Blue', hex: '#0000FF', prompt: 'blue' },
  { id: 'light-blue', label: 'Light Blue', hex: '#ADD8E6', prompt: 'light blue' },
  { id: 'grey', label: 'Grey', hex: '#808080', prompt: 'grey' },
];

const DRESS_OPTIONS = [
  { id: 'suit-3pc', label: '3-Piece Suit', prompt: 'a professional dark 3-piece suit with a tie', icon: Briefcase },
  { id: 'white-shirt', label: 'White Shirt', prompt: 'a formal white shirt with a dark tie', icon: User },
  { id: 'navy-blazer', label: 'Navy Blazer', prompt: 'a navy blue blazer with a white shirt', icon: Briefcase },
  { id: 'black-suit', label: 'Black Suit', prompt: 'a classic black formal suit with a tie', icon: Briefcase },
  { id: 'grey-suit', label: 'Grey Suit', prompt: 'a professional grey suit with a tie', icon: Briefcase },
];

export default function App() {
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [generatedImage, setGeneratedImage] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedSize, setSelectedSize] = useState(PASSPORT_SIZES[0]);
  const [selectedPrintSize, setSelectedPrintSize] = useState(PRINT_PAGE_SIZES[0]);
  const [selectedColor, setSelectedColor] = useState(BG_COLORS[0]);
  const [selectedDress, setSelectedDress] = useState(DRESS_OPTIONS[0]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        setError("Image size must be less than 5MB");
        return;
      }
      const reader = new FileReader();
      reader.onload = (event) => {
        setSelectedImage(event.target?.result as string);
        setGeneratedImage(null);
        setError(null);
      };
      reader.readAsDataURL(file);
    }
  };

  const generatePassportPhoto = async () => {
    if (!selectedImage) return;

    setIsGenerating(true);
    setError(null);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      
      // Extract base64 data
      const base64Data = selectedImage.split(',')[1];
      const mimeType = selectedImage.split(';')[0].split(':')[1];

      const prompt = `Using the uploaded photo as the reference for facial identity, create a high-resolution, print-ready single passport photo (${selectedSize.value}). 
      Preserve the person’s facial features, face shape, skin tone, and overall identity accurately. 
      Minor natural enhancements such as light skin smoothing and subtle blemish removal are allowed, but do not alter facial structure or proportions. 
      Change the outfit to ${selectedDress.prompt}, properly fitted and realistic. 
      The photo must be: Front-facing, Neutral expression, Eyes looking directly at the camera, Head centered, Shoulders visible, Clean, properly aligned edges. 
      Background: solid ${selectedColor.prompt} background, evenly lit and smooth. 
      Lighting should be neutral and studio-style. 
      Final image must look like an official ${selectedSize.value} passport/ID photo, sharp, realistic, and print-ready.`;

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image',
        contents: {
          parts: [
            { inlineData: { data: base64Data, mimeType } },
            { text: prompt }
          ]
        },
        config: {
          imageConfig: {
            aspectRatio: "1:1",
            imageSize: "1K"
          }
        }
      });

      const imagePart = response.candidates?.[0]?.content?.parts.find(p => p.inlineData);
      if (imagePart?.inlineData) {
        setGeneratedImage(`data:image/png;base64,${imagePart.inlineData.data}`);
      } else {
        throw new Error("No image was generated. Please try again.");
      }
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to generate photo. Please check your connection and try again.");
    } finally {
      setIsGenerating(false);
    }
  };

  const downloadImage = () => {
    if (!generatedImage) return;
    const link = document.createElement('a');
    link.href = generatedImage;
    link.download = `passport_photo_${selectedSize.id}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const generatePrintPDF = async () => {
    if (!generatedImage) return;
    setIsPrinting(true);
    try {
      const pdf = new jsPDF({
        orientation: selectedPrintSize.mm.w > selectedPrintSize.mm.h ? 'landscape' : 'portrait',
        unit: 'mm',
        format: selectedPrintSize.id === '4x6' ? [101.6, 152.4] : selectedPrintSize.id
      });

      const imgW = selectedSize.mm.w;
      const imgH = selectedSize.mm.h;
      const margin = 10;
      const spacing = 5;

      const pageW = selectedPrintSize.mm.w;
      const pageH = selectedPrintSize.mm.h;

      let x = margin;
      let y = margin;

      // Calculate how many images can fit
      const cols = Math.floor((pageW - 2 * margin + spacing) / (imgW + spacing));
      const rows = Math.floor((pageH - 2 * margin + spacing) / (imgH + spacing));

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const posX = margin + c * (imgW + spacing);
          const posY = margin + r * (imgH + spacing);
          pdf.addImage(generatedImage, 'PNG', posX, posY, imgW, imgH);
        }
      }

      pdf.save(`passport_print_${selectedPrintSize.id}_${selectedSize.id}.pdf`);
    } catch (err) {
      console.error(err);
      setError("Failed to generate PDF. Please try again.");
    } finally {
      setIsPrinting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 font-sans selection:bg-indigo-100">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-200">
              <Camera className="text-white w-6 h-6" />
            </div>
            <div>
              <h1 className="font-bold text-lg leading-tight tracking-tight">Passport AI</h1>
              <p className="text-[10px] uppercase tracking-widest font-semibold text-indigo-600">AWAIS SOFTWARE WAHRE</p>
            </div>
          </div>
          <div className="hidden sm:flex items-center gap-4 text-slate-500 text-sm">
            <div className="flex items-center gap-1.5">
              <Phone className="w-4 h-4" />
              <span className="font-medium">03161754350</span>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8 sm:py-12">
        <div className="grid lg:grid-cols-12 gap-8 items-start">
          
          {/* Left Column: Controls */}
          <div className="lg:col-span-5 space-y-6">
            <section className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200">
              <h2 className="text-xl font-bold mb-6 flex items-center gap-2">
                <ImageIcon className="w-5 h-5 text-indigo-600" />
                Step 1: Upload Photo
              </h2>
              
              <div 
                onClick={() => fileInputRef.current?.click()}
                className={cn(
                  "relative group cursor-pointer border-2 border-dashed rounded-2xl transition-all duration-300 flex flex-col items-center justify-center p-8 text-center",
                  selectedImage 
                    ? "border-indigo-200 bg-indigo-50/30" 
                    : "border-slate-200 hover:border-indigo-400 hover:bg-slate-50"
                )}
              >
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  onChange={handleImageUpload} 
                  accept="image/*" 
                  className="hidden" 
                />
                
                {selectedImage ? (
                  <div className="relative w-full aspect-square max-w-[200px] rounded-xl overflow-hidden shadow-md">
                    <img src={selectedImage} alt="Preview" className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <RefreshCw className="text-white w-8 h-8" />
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                      <Upload className="text-slate-400 w-8 h-8" />
                    </div>
                    <p className="font-semibold text-slate-700">Click or Drag to Upload</p>
                    <p className="text-sm text-slate-500 mt-1">PNG, JPG up to 5MB</p>
                  </>
                )}
              </div>
            </section>

            <section className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200 space-y-6">
              <h2 className="text-xl font-bold flex items-center gap-2">
                <Maximize className="w-5 h-5 text-indigo-600" />
                Step 2: Configuration
              </h2>

              <div className="space-y-6">
                {/* Size Selection */}
                <label className="block">
                  <span className="text-sm font-semibold text-slate-600 uppercase tracking-wider mb-3 block">Select Dimensions</span>
                  <div className="grid grid-cols-2 gap-2">
                    {PASSPORT_SIZES.map((size) => (
                      <button
                        key={size.id}
                        onClick={() => setSelectedSize(size)}
                        className={cn(
                          "flex flex-col items-start px-3 py-2 rounded-xl border transition-all text-left",
                          selectedSize.id === size.id 
                            ? "bg-indigo-600 border-indigo-600 text-white shadow-lg shadow-indigo-100" 
                            : "bg-white border-slate-200 text-slate-600 hover:border-indigo-300"
                        )}
                      >
                        <span className="text-xs font-bold opacity-80 mb-0.5">{size.id.toUpperCase()}</span>
                        <span className="text-[11px] font-medium leading-tight">{size.label}</span>
                      </button>
                    ))}
                  </div>
                </label>

                {/* Dress Selection */}
                <label className="block">
                  <span className="text-sm font-semibold text-slate-600 uppercase tracking-wider mb-3 block">Professional Attire</span>
                  <div className="grid grid-cols-2 gap-2">
                    {DRESS_OPTIONS.map((dress) => (
                      <button
                        key={dress.id}
                        onClick={() => setSelectedDress(dress)}
                        className={cn(
                          "flex items-center gap-2 px-3 py-2.5 rounded-xl border transition-all text-left",
                          selectedDress.id === dress.id 
                            ? "bg-indigo-600 border-indigo-600 text-white shadow-lg shadow-indigo-100" 
                            : "bg-white border-slate-200 text-slate-600 hover:border-indigo-300"
                        )}
                      >
                        <dress.icon className={cn("w-4 h-4", selectedDress.id === dress.id ? "text-white" : "text-indigo-600")} />
                        <span className="text-[11px] font-bold">{dress.label}</span>
                      </button>
                    ))}
                  </div>
                </label>

                {/* Color Selection */}
                <label className="block">
                  <span className="text-sm font-semibold text-slate-600 uppercase tracking-wider mb-3 block">Background Color</span>
                  <div className="flex flex-wrap gap-3">
                    {BG_COLORS.map((color) => (
                      <button
                        key={color.id}
                        onClick={() => setSelectedColor(color)}
                        className={cn(
                          "group relative w-10 h-10 rounded-full border-2 transition-all flex items-center justify-center",
                          selectedColor.id === color.id ? "border-indigo-600 scale-110" : "border-transparent"
                        )}
                        title={color.label}
                      >
                        <div 
                          className="w-7 h-7 rounded-full shadow-inner border border-slate-200" 
                          style={{ backgroundColor: color.hex }}
                        />
                        {selectedColor.id === color.id && (
                          <div className="absolute -top-1 -right-1 bg-indigo-600 rounded-full p-0.5 shadow-sm">
                            <CheckCircle2 className="w-3 h-3 text-white" />
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                </label>
              </div>

              <button
                disabled={!selectedImage || isGenerating}
                onClick={generatePassportPhoto}
                className={cn(
                  "w-full py-4 rounded-2xl font-bold text-lg flex items-center justify-center gap-2 transition-all shadow-xl",
                  !selectedImage || isGenerating
                    ? "bg-slate-200 text-slate-400 cursor-not-allowed shadow-none"
                    : "bg-indigo-600 text-white hover:bg-indigo-700 active:scale-[0.98] shadow-indigo-200"
                )}
              >
                {isGenerating ? (
                  <>
                    <RefreshCw className="w-6 h-6 animate-spin" />
                    Generating...
                  </>
                ) : (
                  <>
                    <Camera className="w-6 h-6" />
                    Generate Passport Photo
                  </>
                )}
              </button>

              {error && (
                <div className="bg-red-50 border border-red-100 text-red-600 p-4 rounded-xl flex items-start gap-3 animate-in fade-in slide-in-from-top-2">
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                  <p className="text-sm font-medium">{error}</p>
                </div>
              )}
            </section>
          </div>

          {/* Right Column: Result */}
          <div className="lg:col-span-7">
            <div className="bg-white rounded-[2rem] p-8 shadow-sm border border-slate-200 min-h-[600px] flex flex-col">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
                <h2 className="text-2xl font-bold text-slate-800">Result Preview</h2>
                <div className="flex flex-wrap items-center gap-2">
                  {generatedImage && (
                    <>
                      <button 
                        onClick={downloadImage}
                        className="flex items-center gap-2 px-4 py-2.5 bg-slate-100 text-slate-700 rounded-xl font-bold hover:bg-slate-200 transition-colors"
                      >
                        <Download className="w-4 h-4" />
                        PNG
                      </button>
                      <button 
                        onClick={generatePrintPDF}
                        disabled={isPrinting}
                        className="flex items-center gap-2 px-6 py-2.5 bg-emerald-500 text-white rounded-xl font-bold hover:bg-emerald-600 transition-colors shadow-lg shadow-emerald-100 disabled:opacity-50"
                      >
                        {isPrinting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
                        Print PDF
                      </button>
                    </>
                  )}
                </div>
              </div>

              {generatedImage && (
                <div className="mb-6 p-4 bg-slate-50 rounded-2xl border border-slate-100">
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 block">Print Page Size</span>
                  <div className="flex flex-wrap gap-2">
                    {PRINT_PAGE_SIZES.map((size) => (
                      <button
                        key={size.id}
                        onClick={() => setSelectedPrintSize(size)}
                        className={cn(
                          "px-4 py-2 rounded-lg border text-xs font-bold transition-all",
                          selectedPrintSize.id === size.id 
                            ? "bg-indigo-600 border-indigo-600 text-white" 
                            : "bg-white border-slate-200 text-slate-600 hover:border-indigo-300"
                        )}
                      >
                        {size.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex-1 flex flex-col items-center justify-center bg-slate-50 rounded-3xl border border-slate-100 p-8 relative overflow-hidden">
                <AnimatePresence mode="wait">
                  {isGenerating ? (
                    <motion.div 
                      key="loading"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="text-center space-y-6"
                    >
                      <div className="relative w-32 h-32 mx-auto">
                        <div className="absolute inset-0 border-4 border-indigo-100 rounded-full" />
                        <div className="absolute inset-0 border-4 border-indigo-600 rounded-full border-t-transparent animate-spin" />
                        <div className="absolute inset-0 flex items-center justify-center">
                          <User className="w-12 h-12 text-indigo-600 animate-pulse" />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <p className="text-xl font-bold text-slate-800">Processing Identity</p>
                        <p className="text-slate-500 max-w-xs mx-auto">Applying {selectedDress.label} and adjusting studio lighting...</p>
                      </div>
                    </motion.div>
                  ) : generatedImage ? (
                    <motion.div 
                      key="result"
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="space-y-8 text-center"
                    >
                      <div className="relative group">
                        <div className="absolute -inset-4 bg-indigo-500/10 rounded-[2.5rem] blur-2xl group-hover:bg-indigo-500/20 transition-all" />
                        <div className="relative bg-white p-4 rounded-[2rem] shadow-2xl border border-slate-200">
                          <img 
                            src={generatedImage} 
                            alt="Generated Passport" 
                            className="w-full max-w-[350px] aspect-square object-cover rounded-xl"
                          />
                        </div>
                      </div>
                      <div className="flex flex-wrap justify-center gap-4">
                        <div className="bg-white px-4 py-2 rounded-full border border-slate-200 text-sm font-semibold text-slate-600 flex items-center gap-2">
                          <Maximize className="w-4 h-4" />
                          {selectedSize.label}
                        </div>
                        <div className="bg-white px-4 py-2 rounded-full border border-slate-200 text-sm font-semibold text-slate-600 flex items-center gap-2">
                          <Palette className="w-4 h-4" />
                          {selectedColor.label} BG
                        </div>
                        <div className="bg-white px-4 py-2 rounded-full border border-slate-200 text-sm font-semibold text-slate-600 flex items-center gap-2">
                          <Briefcase className="w-4 h-4" />
                          {selectedDress.label}
                        </div>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div 
                      key="empty"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="text-center space-y-4"
                    >
                      <div className="w-24 h-24 bg-slate-200 rounded-full flex items-center justify-center mx-auto opacity-50">
                        <ImageIcon className="w-10 h-10 text-slate-400" />
                      </div>
                      <p className="text-slate-400 font-medium">Your generated photo will appear here</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div className="mt-8 grid grid-cols-2 gap-4">
                <div className="p-4 bg-indigo-50/50 rounded-2xl border border-indigo-100/50">
                  <p className="text-[10px] uppercase font-bold text-indigo-600 mb-1">Developer</p>
                  <p className="text-sm font-bold text-slate-800">AWAIS SOFTWARE WAHRE</p>
                </div>
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200">
                  <p className="text-[10px] uppercase font-bold text-slate-500 mb-1">Contact Support</p>
                  <p className="text-sm font-bold text-slate-800">03161754350</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="max-w-7xl mx-auto px-4 py-12 border-t border-slate-200 mt-12">
        <div className="flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-2 opacity-50">
            <Camera className="w-5 h-5" />
            <span className="font-bold tracking-tight">Passport AI</span>
          </div>
          <p className="text-slate-400 text-sm text-center">
            &copy; 2026 AWAIS SOFTWARE WAHRE. All rights reserved. Professional AI Photo Generation.
          </p>
          <div className="flex items-center gap-6">
            <span className="text-slate-400 text-sm font-medium">Privacy Policy</span>
            <span className="text-slate-400 text-sm font-medium">Terms of Service</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

