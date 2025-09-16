import * as fs from "fs";
import { GoogleGenAI } from "@google/genai";

// Use Gemini 2.5 Flash Image Preview (Nano-Banana) for image processing
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export async function processImageWithGemini(
  imageBuffer: Buffer, 
  prompt: string
): Promise<Buffer> {
  try {
    const imageBase64 = imageBuffer.toString("base64");
    
    const contents = [
      { 
        text: prompt 
      },
      {
        inlineData: {
          data: imageBase64,
          mimeType: "image/jpeg",
        },
      },
    ];

    // Use Gemini 2.5 Flash Image Preview for image editing
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-image-preview",
      contents: contents,
    });

    const candidates = response.candidates;
    if (!candidates || candidates.length === 0) {
      throw new Error("No image generated from Gemini");
    }

    const content = candidates[0].content;
    if (!content || !content.parts) {
      throw new Error("No content parts in response");
    }

    // Find the image part in the response
    for (const part of content.parts) {
      if (part.inlineData && part.inlineData.data) {
        return Buffer.from(part.inlineData.data, "base64");
      }
    }
    
    throw new Error("No image data found in response");
  } catch (error) {
    console.error("Gemini image processing error:", error);
    throw new Error(`Failed to process image with Gemini: ${error}`);
  }
}

export async function removeBackgroundWithGemini(imageBuffer: Buffer): Promise<Buffer> {
  const prompt = `Remove the background from this product image and replace it with a clean white background. Keep the product exactly as it is, just remove and replace the background to make it look professional for e-commerce.`;
  return processImageWithGemini(imageBuffer, prompt);
}

export async function enhanceImageWithGemini(
  imageBuffer: Buffer, 
  enhancementType: string
): Promise<Buffer> {
  let prompt = "";
  
  switch (enhancementType) {
    case "studio-lighting":
      prompt = "Enhance this product image with professional studio lighting. Add soft, even lighting that eliminates harsh shadows and makes the product look premium and professional.";
      break;
    case "marble-background":
      prompt = "Remove the background from this product image and replace it with a luxurious marble background. Keep the product exactly as it is, just change the background to elegant white marble with subtle veining.";
      break;
    case "white-background":
      prompt = "Remove the background from this product image and replace it with a clean, pure white background. Make it look like a professional e-commerce product photo.";
      break;
    default:
      prompt = enhancementType; // Use custom prompt
  }
  
  return processImageWithGemini(imageBuffer, prompt);
}