'use client'

import { useEffect, useState, use } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import * as faceapi from 'face-api.js'

interface Event {
  id: string
  name: string
  date: string
  pricePerPhoto: number
  shareLink: string
  _count: {
    photos: number
  }
}

interface Photo {
  id: string
  filename: string
  path: string
  faceDescriptors: string | null
}

export default function EventManagement({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params)
  const router = useRouter()
  const [event, setEvent] = useState<Event | null>(null)
  const [photos, setPhotos] = useState<Photo[]>([])
  const [uploading, setUploading] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [modelsLoaded, setModelsLoaded] = useState(false)

  useEffect(() => {
    loadModels()
    fetchEvent()
  }, [])

  const loadModels = async () => {
    try {
      await faceapi.nets.ssdMobilenetv1.loadFromUri('/models')
      await faceapi.nets.faceLandmark68Net.loadFromUri('/models')
      await faceapi.nets.faceRecognitionNet.loadFromUri('/models')
      setModelsLoaded(true)
    } catch (error) {
      console.error('Failed to load face-api models:', error)
    }
  }

  const fetchEvent = async () => {
    try {
      const response = await fetch(`/api/events/${resolvedParams.id}`)
      if (response.ok) {
        const data = await response.json()
        setEvent(data.event)
        setPhotos(data.event.photos || [])
      }
    } catch (error) {
      console.error('Failed to fetch event:', error)
    }
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0) return

    setUploading(true)

    try {
      const formData = new FormData()
      formData.append('eventId', resolvedParams.id)
      
      for (let i = 0; i < files.length; i++) {
        formData.append('files', files[i])
      }

      const response = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      })

      if (response.ok) {
        const data = await response.json()
        setPhotos([...photos, ...data.photos])
        
        // Process faces after upload
        if (modelsLoaded) {
          processFaces(data.photos)
        }
      }
    } catch (error) {
      console.error('Upload failed:', error)
    } finally {
      setUploading(false)
    }
  }

  const processFaces = async (photosToProcess: Photo[]) => {
    setProcessing(true)

    for (const photo of photosToProcess) {
      try {
        const img = await faceapi.fetchImage(photo.path)
        const detections = await faceapi
          .detectAllFaces(img)
          .withFaceLandmarks()
          .withFaceDescriptors()

        if (detections.length > 0) {
          const descriptors = detections.map(d => Array.from(d.descriptor))

          await fetch('/api/process-faces', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              photoId: photo.id,
              faceDescriptors: descriptors,
            }),
          })
        }
      } catch (error) {
        console.error('Failed to process face:', error)
      }
    }

    setProcessing(false)
    fetchEvent()
  }

  const copyShareLink = () => {
    if (event) {
      const url = `${window.location.origin}/event/${event.shareLink}`
      navigator.clipboard.writeText(url)
      alert('Link copiado!')
    }
  }

  if (!event) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-gray-600">Carregando...</div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex justify-between items-center">
            <div>
              <Link href="/dashboard" className="text-indigo-600 hover:text-indigo-700 text-sm">
                ← Voltar
              </Link>
              <h1 className="text-2xl font-bold text-gray-900 mt-1">{event.name}</h1>
            </div>
            <button
              onClick={copyShareLink}
              className="bg-indigo-600 text-white px-6 py-2 rounded-lg hover:bg-indigo-700 font-medium"
            >
              Copiar Link do Evento
            </button>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="bg-white rounded-xl shadow-sm p-6 mb-8">
          <div className="grid md:grid-cols-3 gap-6">
            <div>
              <p className="text-sm text-gray-600">Data do Evento</p>
              <p className="text-lg font-bold text-gray-900">
                {new Date(event.date).toLocaleDateString('pt-BR')}
              </p>
            </div>
            <div>
              <p className="text-sm text-gray-600">Preço por Foto</p>
              <p className="text-lg font-bold text-gray-900">
                R$ {event.pricePerPhoto.toFixed(2)}
              </p>
            </div>
            <div>
              <p className="text-sm text-gray-600">Total de Fotos</p>
              <p className="text-lg font-bold text-gray-900">{photos.length}</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-6 mb-8">
          <h2 className="text-xl font-bold text-gray-900 mb-4">Upload de Fotos</h2>
          
          {!modelsLoaded && (
            <div className="bg-yellow-50 text-yellow-800 p-3 rounded-lg mb-4">
              Carregando modelos de reconhecimento facial...
            </div>
          )}

          {processing && (
            <div className="bg-blue-50 text-blue-800 p-3 rounded-lg mb-4">
              Processando rostos nas fotos...
            </div>
          )}

          <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center">
            <input
              type="file"
              multiple
              accept="image/*"
              onChange={handleFileUpload}
              disabled={uploading}
              className="hidden"
              id="file-upload"
            />
            <label
              htmlFor="file-upload"
              className="cursor-pointer inline-block bg-indigo-600 text-white px-6 py-3 rounded-lg hover:bg-indigo-700 font-medium disabled:opacity-50"
            >
              {uploading ? 'Enviando...' : 'Selecionar Fotos'}
            </label>
            <p className="text-gray-600 mt-2 text-sm">
              Selecione múltiplas fotos para upload
            </p>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-6">
          <h2 className="text-xl font-bold text-gray-900 mb-4">
            Fotos do Evento ({photos.length})
          </h2>
          
          {photos.length === 0 ? (
            <p className="text-gray-600 text-center py-8">
              Nenhuma foto enviada ainda.
            </p>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {photos.map((photo) => (
                <div key={photo.id} className="relative group">
                  <img
                    src={photo.path}
                    alt={photo.filename}
                    className="w-full h-32 object-cover rounded-lg"
                  />
                  <div className="absolute inset-0 bg-black bg-opacity-0 group-hover:bg-opacity-50 transition-opacity rounded-lg flex items-center justify-center">
                    {photo.faceDescriptors ? (
                      <span className="text-white text-xs opacity-0 group-hover:opacity-100">
                        ✓ Processada
                      </span>
                    ) : (
                      <span className="text-white text-xs opacity-0 group-hover:opacity-100">
                        Processando...
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
