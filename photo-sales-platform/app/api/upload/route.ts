import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/session'
import { prisma } from '@/lib/prisma'
import { writeFile, mkdir } from 'fs/promises'
import { join } from 'path'
import { existsSync } from 'fs'

export async function POST(request: NextRequest) {
  try {
    const user = await getSession()

    if (!user || user.role !== 'photographer') {
      return NextResponse.json(
        { error: 'Not authorized' },
        { status: 403 }
      )
    }

    const formData = await request.formData()
    const eventId = formData.get('eventId') as string
    const files = formData.getAll('files') as File[]

    if (!eventId || files.length === 0) {
      return NextResponse.json(
        { error: 'Event ID and files are required' },
        { status: 400 }
      )
    }

    // Verify event belongs to user
    const event = await prisma.event.findFirst({
      where: {
        id: eventId,
        photographerId: user.id,
      },
    })

    if (!event) {
      return NextResponse.json(
        { error: 'Event not found' },
        { status: 404 }
      )
    }

    const uploadDir = join(process.cwd(), 'public', 'uploads', eventId)
    
    if (!existsSync(uploadDir)) {
      await mkdir(uploadDir, { recursive: true })
    }

    const uploadedPhotos = []

    for (const file of files) {
      const bytes = await file.arrayBuffer()
      const buffer = Buffer.from(bytes)

      const filename = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.-]/g, '_')}`
      const filepath = join(uploadDir, filename)

      await writeFile(filepath, buffer)

      const photo = await prisma.photo.create({
        data: {
          filename: file.name,
          path: `/uploads/${eventId}/${filename}`,
          eventId,
        },
      })

      uploadedPhotos.push(photo)
    }

    return NextResponse.json({
      success: true,
      photos: uploadedPhotos,
    })
  } catch (error) {
    console.error('Upload error:', error)
    return NextResponse.json(
      { error: 'Failed to upload files' },
      { status: 500 }
    )
  }
}
